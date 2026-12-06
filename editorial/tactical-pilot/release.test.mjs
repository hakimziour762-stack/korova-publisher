import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fingerprint,reviewFingerprint} from './gate.mjs';
import {eligible,queueItem,matchIssue,release,renderReviewed} from './release.mjs';
const sample=JSON.parse(readFileSync(new URL('./real-match-sample.json',import.meta.url),'utf8'));
const NOW=Date.parse('2026-12-02T22:25:00Z'); // simulated 23:25 Algeria, not a recorded nomination
const clock=()=>NOW;
const env={KOROVA_TACTICAL_REVIEW_REQUIRED:'1',KOROVA_TACTICAL_ENV_ENABLE:'1',GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',GOOGLE_REFRESH_TOKEN:'test'};
const mockWorker={id:'5795543',home:'نيوكاسل يونايتد',away:'مانشستر يونايتد',home_score:2,away_score:1,league_name:'🏴 الدوري الإنجليزي الممتاز',date:'2026-12-02',status:'finished'};
const queue=e=>({standard:'2.1',entries:[e]});
function draft(){const e=structuredClone(sample);e.writer='test-writer';e.nominatedAt='2026-12-02T22:20:00Z';e.novelty={state:'not_found',note:'Simulated only; no real novelty sign-off.'};return e;}
function signed(e=draft()){
 delete e.review;delete e.approval;const digest=fingerprint(e);
 e.review={by:'test-reviewer',on:'2026-12-02',fingerprint:digest,checks:Object.fromEntries(['facts','rights','opponent','titleWithinEvidence','novelty','classification'].map(x=>[x,true])),claims:{C01:'verified'}};
 e.approval={by:'test-chief',on:'2026-12-02',fingerprint:digest,reviewFingerprint:reviewFingerprint(e.review),decision:'approve'};return e;
}
function mocked({worker=mockWorker,items=[],badList=false,postFailure=0,badReadback=false}={}){
 const calls=[];let sent,posts=0;
 const fetchImpl=async(url,opt={})=>{
  const u=new URL(url);calls.push({u,opt});
  const ok=(x,status=200)=>new Response(JSON.stringify(x),{status});
  if(u.hostname==='api.korova.dpdns.org')return ok({match:worker});
  if(u.hostname==='oauth2.googleapis.com')return ok({access_token:'test-token'});
  assert.equal(u.hostname,'www.googleapis.com');
  if(opt.method==='POST'){posts++;sent=JSON.parse(opt.body);return postFailure?ok({},postFailure):ok({id:'118813'});}
  if(u.pathname.endsWith('/118813'))return ok({id:'118813',status:'LIVE',url:'https://korovasa.blogspot.com/2026/12/mock.html',...sent,...(badReadback?{content:'unexpected'}:{})});
  assert.equal(u.pathname.endsWith('/posts'),true);assert.equal(u.searchParams.get('labels'),'تحليل-تكتيكي');
  return ok(badList?{}:{kind:'blogger#postList',items});
 };
 return {fetchImpl,calls,get sent(){return sent;},get posts(){return posts;}};
}
const forbidden=async()=>{assert.fail('unexpected I/O');};
test('an empty queue does nothing; the verified real match remains unsigned',async()=>{
 assert.equal((await release({queue:{standard:'2.1',entries:[]},clock,fetchImpl:forbidden,mode:'apply'})).reason,'EMPTY_QUEUE');
 assert.equal(sample.fixture.matchId,'5795543');assert.equal(sample.fixture.finishedAt,'2026-12-02T22:07:42Z');assert.equal(sample.review,undefined);
 const result=await release({queue:queue(sample),clock,fetchImpl:forbidden,mode:'apply'});assert.equal(result.eligible,false);assert(result.blockers.includes('NOVELTY_PENDING'));
});
test('the real match with simulated sign-offs is previewable and opens no network',async()=>{
 assert.deepEqual(await release({queue:queue(signed()),clock,fetchImpl:forbidden}),{eligible:true,published:false,reason:'PREVIEW_READY',matchId:'5795543'});
});
test('each release needs a signed edition, attached evidence sections and a finish source',()=>{
 const e=signed();e.sections[0].heading+=' changed';assert.equal(eligible(e,NOW).reason,'PENDING_HUMAN');
 delete e.fixture.finishSource;assert.equal(eligible(signed(e),NOW).reason,'RELEASE_FIELDS_INCOMPLETE');
 const x=draft();x.sections.forEach(s=>s.claims=[]);assert.equal(eligible(signed(x),NOW).reason,'RELEASE_FIELDS_INCOMPLETE');
});
test('render escapes editorial text and links claim-level source and exact edition',()=>{
 const e=draft();e.sections[0].text='<script>bad</script>';const h=renderReviewed(e,fingerprint(e));
 assert.match(h,/&lt;script&gt;/);assert.doesNotMatch(h,/<script>/);assert.match(h,/korova-match:5795543/);assert.match(h,/premierleague\.com/);
});
test('published day rechecked before sending a write, with a buffer to avoid crossing midnight',async()=>{
 const q=queue(signed());assert.equal(queueItem(q,Date.parse('2026-12-02T23:00:00Z')).reason,'EXPIRED_MATCH_DAY');
 assert.equal(queueItem(q,Date.parse('2026-12-02T22:59:05Z')).reason,'MIDNIGHT_WRITE_CUTOFF');
 const n=mocked();let t=0;
 const r=await release({queue:q,mode:'apply',clock:()=>t++?Date.parse('2026-12-02T23:00:00Z'):NOW,fetchImpl:n.fetchImpl,env});
 assert.equal(r.reason,'MATCH_DAY_EXPIRED_BEFORE_WRITE');assert.equal(n.posts,0);
});
test('protection flag and environment enable secret both required before any I/O',async()=>{
 for(const x of [{...env,KOROVA_TACTICAL_REVIEW_REQUIRED:''},{...env,KOROVA_TACTICAL_ENV_ENABLE:''}])await assert.rejects(release({queue:queue(signed()),clock,mode:'apply',fetchImpl:forbidden,env:x}),/TACTICAL_PRODUCTION_DISABLED/);
});
test('score, teams, status and fixture ID are independently checked before OAuth',async()=>{
 const e=signed();assert.equal(matchIssue(e,mockWorker),'');
 for(const worker of [{...mockWorker,home_score:3},{...mockWorker,status:'scheduled'},{...mockWorker,status_text:'FT awarded'},{...mockWorker,id:'99'},{...mockWorker,away:'another'},{...mockWorker,home_score:''}]){
  const n=mocked({worker});await assert.rejects(release({queue:queue(e),clock,mode:'apply',fetchImpl:n.fetchImpl,env}),/MISMATCH/);assert.equal(n.calls.length,1);
 }
});
test('duplicate live or draft tactical record is not replaced',async()=>{
 for(const status of ['LIVE','DRAFT','SCHEDULED']){
  const n=mocked({items:[{id:'1',status,content:'<!-- korova-match:5795543 -->',title:'old'}]});
  const r=await release({queue:queue(signed()),clock,mode:'apply',fetchImpl:n.fetchImpl,env});assert.equal(r.reason,'TACTICAL_POST_EXISTS');assert.equal(n.posts,0);
 }
});
test('a duplicate angle marker in the last 12 published analyses blocks a different match',async()=>{
 const e=signed();const h=renderReviewed(e,fingerprint(e)).replace('korova-match:5795543','korova-match:17');const n=mocked({items:[{id:'1',status:'LIVE',content:h,title:'Different title'}]});
 assert.equal((await release({queue:queue(e),clock,mode:'apply',fetchImpl:n.fetchImpl,env})).reason,'RECENT_SAME_ANGLE');
});
test('one Blogger create, correct category, then exact admin readback (mock)',async()=>{
 const n=mocked();const r=await release({queue:queue(signed()),clock,mode:'apply',fetchImpl:n.fetchImpl,env});
 assert.equal(r.published,true);assert.equal(n.posts,1);assert.deepEqual(n.sent.labels,['تحليل-تكتيكي','مقالات','KOROVA أصلي']);assert.equal(n.calls.at(-1).u.pathname.endsWith('/118813'),true);
});
test('unconfirmed list or write fails closed; ambiguous create is not retried',async()=>{
 for(const [setup,posts,msg] of [[{badList:true},0,'BLOGGER_LIST_UNCONFIRMED'],[{postFailure:503},1,'HTTP_503'],[{badReadback:true},1,'BLOGGER_WRITE_SENT_BUT_UNCONFIRMED']]){
  const n=mocked(setup);await assert.rejects(release({queue:queue(signed()),clock,mode:'apply',fetchImpl:n.fetchImpl,env}),new RegExp(msg));assert.equal(n.posts,posts);
 }
});
