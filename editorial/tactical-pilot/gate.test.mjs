import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspect, fingerprint, reviewFingerprint, runLedger, nominationIssues } from './gate.mjs';

const ledger=JSON.parse(readFileSync(new URL('./ledger.json',import.meta.url),'utf8'));
const draft=()=>{const a=structuredClone(ledger.entries[1]);delete a.purpose;a.fixture.date='2026-12-02';a.fixture.finishedAt='2026-12-02T08:00:00+01:00';a.fixture.status='FINISHED';a.nominatedAt='2026-12-02T09:00:00+01:00';a.writer='SampleWriter';a.novelty={state:'not_found',note:'Synthetic fixture for gate tests only.'};return a;};
function sign(a){const f=fingerprint(a);a.review={by:'OtherReviewer',on:'2026-12-02',fingerprint:f,checks:Object.fromEntries(['facts','rights','opponent','titleWithinEvidence','novelty','classification'].map(c=>[c,true])),claims:Object.fromEntries(a.claims.map(c=>[c.id,'verified']))};a.approval={by:'Editor',on:'2026-12-02',fingerprint:f,reviewFingerprint:reviewFingerprint(a.review),decision:'approve'};return a;}
const opp=(n,half=1,m='one-match')=>({match:m,possession:`poss-${n}`,locator:`fixture event ${n}`,half});

test('the initial ledger flags the prior angle and the archive calibration, with eight empty slots',()=>{
  const r=runLedger(ledger);
  assert.equal(r[0].state,'HOLD_DUPLICATE');assert.equal(r[1].state,'CALIBRATION_ONLY');assert.ok(r[1].blockers.includes('ARCHIVE_NOT_FOR_PUBLICATION'));assert.equal(r.filter(x=>x.state==='EMPTY').length,8);
});
test('candidate slots fixed and ordered; no moving later entries into a rejected slot',()=>{
  assert.throws(()=>runLedger({...ledger,entries:[...ledger.entries].reverse()}),/T01/);assert.throws(()=>runLedger({...ledger,entries:ledger.entries.slice(1)}),/T01/);
});
test('a structurally complete draft still waits for human reviewers',()=>assert.equal(inspect(draft()).state,'PENDING_HUMAN'));
test('a fixture can reach recorded status, without any publication flag',()=>{
  const r=inspect(sign(draft()));assert.equal(r.state,'RECORDED_FOR_EDITORIAL_REVIEW');assert.deepEqual(r.blockers,[]);assert.equal(r.publish,undefined);
});
test('missing claim check or author self-review is blocked',()=>{
  const a=sign(draft());a.review.by=' @samplewriter ';a.review.claims={};const r=inspect(a);assert.ok(r.blockers.includes('SECOND_REVIEW_MISSING_OR_STALE'));assert.ok(r.blockers.includes('CLAIM_REVIEW_INCOMPLETE'));
});
test('approval is tied to the exact review as well as the draft',()=>{
  const a=sign(draft());a.review.by='AnotherReviewer';assert.ok(inspect(a).blockers.includes('APPROVAL_MISSING_OR_STALE'));
});
test('a change to title or evidence invalidates sign-off',()=>{
  for(const alter of [a=>a.title+=' revised',a=>a.claims[0].evidence[0].locator+=' revised']){
    const a=sign(draft());alter(a);const r=inspect(a);assert.equal(r.state,'PENDING_HUMAN');assert.ok(r.blockers.includes('SECOND_REVIEW_MISSING_OR_STALE'));assert.ok(r.blockers.includes('APPROVAL_MISSING_OR_STALE'));
  }
});
test('lineup, statistical totals, and nominally technical context cannot establish collective movement',()=>{
  const a=draft();a.claims[0].evidence[0].level='E6';assert.ok(inspect(a).blockers.includes('C01:EVIDENCE_LEVEL'));
  a.claims[0].evidence[0].level='E5';assert.ok(inspect(a).blockers.includes('C01:EVIDENCE_LEVEL'));
});
test('a narrow single-play claim can use an adequate partial clip',()=>{
  const a=draft();a.format='single-play';a.claims[0].kind='single-play';a.claims[0].evidence[0].level='E4';assert.equal(inspect(a).state,'PENDING_HUMAN');
});
test('two camera angles of the same possession cannot establish recurrence',()=>{
  const a=draft();Object.assign(a.claims[0],{scope:'recurs',fullMatchWording:false,opportunities:[opp(1),{...opp(1),locator:'other camera'}]});assert.ok(inspect(a).blockers.includes('C01:INDEPENDENT_POSSESSIONS'));
  a.claims[0].opportunities[1]=opp(2);assert.equal(inspect(a).state,'PENDING_HUMAN');a.claims[0].fullMatchWording=true;assert.ok(inspect(a).blockers.includes('C01:RECURRENCE_SCOPE'));
  a.claims[0].opportunities.push(opp(3,2));assert.equal(inspect(a).state,'PENDING_HUMAN');
});
test('dominance requires material share, denominator and full-window coverage',()=>{
  const a=draft();const c=a.claims[0];Object.assign(c,{scope:'dominant',opportunities:[opp(1),opp(2)],sample:{hits:3,total:20,eligible:'defined',window:'second half',coverage:'complete-window'}});assert.ok(inspect(a).blockers.includes('C01:DOMINANCE_SAMPLE'));
  c.sample.hits=14;assert.equal(inspect(a).state,'PENDING_HUMAN');delete c.sample.eligible;assert.ok(inspect(a).blockers.includes('C01:DOMINANCE_SAMPLE'));
});
test('before/after across red card or score change needs limitation and noncausal wording',()=>{
  const a=draft();a.format='before-after';const c=a.claims[0];Object.assign(c,{scope:'change',before:{locator:'50–60',minutes:10,scoreState:'0–0',playerCount:'11v11'},after:{locator:'60–70',minutes:10,scoreState:'1–0',playerCount:'11v10'},alternative:'red card',wording:'interpretation'});assert.ok(inspect(a).blockers.includes('C01:CHANGE_CONTEXT'));
  c.contextLimit='Both score and red card changed; no causal conclusion.';c.wording='sequence';assert.equal(inspect(a).state,'PENDING_HUMAN');
});
test('study scope cannot use one match as evidence of an era',()=>{
  const a=draft();a.format='multi-match';Object.assign(a.claims[0],{scope:'study',sampling:'Same match context, selection declared in advance.',opportunities:[opp(1),opp(2),opp(3)]});assert.ok(inspect(a).blockers.includes('C01:STUDY_SCOPE'));a.claims[0].opportunities=[opp(1,1,'game1'),opp(2,1,'game2'),opp(3,1,'game3')];assert.equal(inspect(a).state,'PENDING_HUMAN');
});
test('research trace requires safe URL, a locator, and limits',()=>{
  const a=draft();a.claims[0].evidence[0].url='http://example.org';a.claims[0].evidence[1].url='https://user:pass@example.org';a.claims[0].evidence[0].locator='';assert.ok(inspect(a).blockers.includes('C01:EVIDENCE_FIELDS'));
});


test('same-day window closes at midnight Algeria time, not UTC and not 24 hours later',()=>{
  const a=draft(), now=Date.parse('2026-12-03T01:00:00Z');
  a.fixture.finishedAt='2026-12-02T23:55:00+01:00';
  a.nominatedAt='2026-12-02T22:59:59Z';assert.deepEqual(nominationIssues(a,now),[]);
  a.nominatedAt='2026-12-02T23:00:00Z';assert.deepEqual(nominationIssues(a,now),['MATCH_NOT_FINISHED_ON_NOMINATION_DAY']);
  assert.equal(inspect(a,{now}).state,'NEEDS_WORK');
});
test('a fixture crossing midnight is assigned to its finish day, not its kickoff day',()=>{
  const a=draft(),now=Date.parse('2026-12-03T03:00:00Z');
  a.fixture.finishedAt='2026-12-03T00:20:00+01:00';a.nominatedAt='2026-12-02T23:21:00Z';
  assert.deepEqual(nominationIssues(a,now),[]);
});
test('a next-day sign-off cannot clear a same-day nomination',()=>{
  const a=sign(draft());a.approval.on='2026-12-03';
  assert.ok(inspect(a,{now:Date.parse('2026-12-03T10:00:00Z')}).blockers.includes('SAME_DAY_SIGNOFF_REQUIRED'));
});
test('does not use an article date instead of actual finish, and rejects scheduled or future nominations',()=>{
  const a=draft(), now=Date.parse('2026-12-02T12:00:00Z');
  for (const bad of ['2026-12-01T20:00:00','2026-11-31T20:00:00Z']){
    a.fixture.finishedAt=bad;assert.ok(nominationIssues(a,now).includes('MATCH_FINISH_OR_NOMINATION_MISSING'));
  }
  a.fixture.finishedAt='2026-12-02T08:00:00+01:00';a.fixture.status='SCHEDULED';assert.ok(nominationIssues(a,now).includes('MATCH_FINISH_OR_NOMINATION_MISSING'));
  a.fixture.status='FINISHED';a.nominatedAt='2026-12-02T15:00:00Z';assert.ok(nominationIssues(a,now).includes('NOMINATION_TIME_INVALID'));
});
test('the archived example cannot be cleared by adding sign-offs',()=>{
  assert.equal(inspect(sign(structuredClone(ledger.entries[1]))).state,'CALIBRATION_ONLY');
});
