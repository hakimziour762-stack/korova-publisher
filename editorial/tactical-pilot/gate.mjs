import { createHash } from 'node:crypto';
import { readFileSync, appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const VERSION = '2.1';
const localCalendar = new Intl.DateTimeFormat('en-CA', {timeZone:'Africa/Algiers',year:'numeric',month:'2-digit',day:'2-digit'});
export function editorialDay(ms) {
  const parts = Object.fromEntries(localCalendar.formatToParts(ms).map(p=>[p.type,p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
function instant(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(s) || !date(s.slice(0,10))) return NaN;
  return Date.parse(s);
}
export function nominationIssues(article, now = Date.now()) {
  const f=article.fixture;
  const finished=instant(f?.finishedAt), nominated=instant(article.nominatedAt);
  if (f?.status !== 'FINISHED' || !Number.isFinite(finished) || !Number.isFinite(nominated) || !Number.isFinite(now)) return ['MATCH_FINISH_OR_NOMINATION_MISSING'];
  const finishDay=editorialDay(finished);
  if (!date(f?.date) || Math.abs(Date.parse(finishDay)-Date.parse(f.date)) > 86400000) return ['FINISH_DATE_INCONSISTENT'];
  if (nominated < finished || nominated > now) return ['NOMINATION_TIME_INVALID'];
  return finishDay!==editorialDay(nominated) ? ['MATCH_NOT_FINISHED_ON_NOMINATION_DAY'] : [];
}
const TEXT = (s, max = 4000) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;
const date = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const person = s => TEXT(s,80) ? s.normalize('NFKC').trim().replace(/^@/,'').replace(/\s+/g,' ').toLowerCase() : '';
const area = new Set(['خروج من الضغط','تقدّم','صناعة فرص','منع التقدّم','حماية المنطقة','تحوّل','كرات ثابتة','إدارة وضع المباراة']);
const mechanism = new Set(['لاعب حر','زيادة عددية','دوران أدوار','هبوط محور','انطلاق خلف الخط','تغيير جهة','لعب مباشر','توجيه الضغط','غلق ممر','تضييق الكتلة','ضغط بعد الفقد','تراجع وتأمين','رقابة/حجب','تغيير دور أو عدد']);
const formats = new Set(['pattern','before-after','single-play','multi-match']);
const kinds = new Set(['collective','single-play','on-ball']);
const scopes = new Set(['instance','recurs','dominant','change','study']);
const higher = ['E1','E2','E3'];
const legalLevels = [...higher,'E4','E5','E6'];
const blocks = ['facts','rights','opponent','titleWithinEvidence','novelty','classification'];
function validURL(s) {
  if (!TEXT(s,1000)) return false;
  try { const u = new URL(s); return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.'); } catch { return false; }
}
function stable(x) {
  if (Array.isArray(x)) return x.map(stable);
  if (x && typeof x === 'object') return Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])]));
  return x;
}
const isRecord = x => !!x && typeof x === 'object' && !Array.isArray(x);
// All material, evidence and duplicates travel with the version. Only signatures are stripped.
export function reviewFingerprint(review) {
  return createHash('sha256').update(JSON.stringify(stable(review ?? null))).digest('hex');
}
export function fingerprint(article) {
  const { review, approval, ...content } = article;
  return createHash('sha256').update(JSON.stringify(stable({ standard:VERSION, article:content }))).digest('hex');
}
const meaningfulEvidence = e => isRecord(e) && legalLevels.includes(e.level) && ['support','context'].includes(e.role) && validURL(e.url) && TEXT(e.publisher,140) && TEXT(e.locator,600) && TEXT(e.limits,600) && date(e.checkedOn);
function supports(c, evidence) {
  if (evidence.role!=='support') return false;
  if (c.kind==='collective') return higher.includes(evidence.level);
  if (c.kind==='single-play') return [...higher,'E4','E5'].includes(evidence.level);
  return [...higher,'E5'].includes(evidence.level);
}
const opportunity = o => isRecord(o) && TEXT(o.match,140) && TEXT(o.possession,100) && TEXT(o.locator,160) && Number.isInteger(o.half) && o.half>=1 && o.half<=4;
const window = w => isRecord(w) && TEXT(w.locator,180) && Number.isFinite(w.minutes) && w.minutes>0 && w.minutes<=90 && TEXT(w.scoreState,160) && TEXT(w.playerCount,80);
function claimProblems(c) {
  const issues = [];
  if (!isRecord(c) || !TEXT(c.id,30) || !TEXT(c.text,1000) || !kinds.has(c.kind) || !scopes.has(c.scope)) return ['CLAIM_FIELDS'];
  if (!TEXT(c.countercheck,1200)) issues.push('CLAIM_COUNTERCHECK');
  let ev = Array.isArray(c.evidence) ? c.evidence : [];
  if (!ev.length || ev.length>8 || !ev.every(meaningfulEvidence)) issues.push('EVIDENCE_FIELDS');
  if (!ev.some(e=>meaningfulEvidence(e)&&supports(c,e))) issues.push('EVIDENCE_LEVEL');
  if (c.scope==='recurs' || c.scope==='dominant' || c.scope==='study') {
    let list=Array.isArray(c.opportunities) ? c.opportunities : [];
    if (!list.every(opportunity) || new Set(list.map(o=>`${o?.match}\n${o?.possession}`)).size!==list.length) issues.push('INDEPENDENT_POSSESSIONS');
    if (c.scope==='recurs' && (!Array.isArray(c.opportunities) || typeof c.fullMatchWording !== 'boolean' || list.length<2 || (c.fullMatchWording && (list.length<3 || new Set(list.map(x=>x?.half)).size<2)))) issues.push('RECURRENCE_SCOPE');
    if (c.scope==='study' && (new Set(list.map(o=>o?.match).filter(Boolean)).size<3 || !TEXT(c.sampling,800))) issues.push('STUDY_SCOPE');
    if (c.scope==='dominant') {
      const n=c.sample;
      if (!isRecord(n) || !Number.isInteger(n.total) || !Number.isInteger(n.hits) || n.total<10 || n.hits/n.total<0.65 || n.hits>n.total || list.length<2 || n.hits<list.length || n.coverage!=='complete-window' || !TEXT(n.eligible,500) || !TEXT(n.window,250)) issues.push('DOMINANCE_SAMPLE');
    }
  }
  if (c.scope==='change') {
    const b=c.before, a=c.after;
    if (!window(b) || !window(a) || !TEXT(c.alternative,800) || !['sequence','interpretation'].includes(c.wording) ||
        ((b.minutes!==a.minutes || b.scoreState!==a.scoreState || b.playerCount!==a.playerCount) && (!TEXT(c.contextLimit,800) || c.wording!=='sequence'))) issues.push('CHANGE_CONTEXT');
  }
  return issues;
}
export function inspect(a, {now=Date.now()}={}) {
  if (!isRecord(a)) return { state:'NEEDS_WORK', fingerprint:'', blockers:['INVALID_ARTICLE'] };
  const draftIssues=[], sigIssues=[];
  if (!/^T(?:0[1-9]|10)$/.test(a.id) || !TEXT(a.revision,50) || !formats.has(a.format) || a.category!=='تحليل-تكتيكي') draftIssues.push('ARTICLE_META');
  if (!isRecord(a.fixture) || !TEXT(a.fixture.home,140) || !TEXT(a.fixture.away,140) || a.fixture.home===a.fixture.away || !date(a.fixture.date) || !TEXT(a.fixture.competition,140) || !validURL(a.fixture.official)) draftIssues.push('FIXTURE_FIELDS');
  if (!TEXT(a.question,400) || !TEXT(a.title,180) || !TEXT(a.body,15000) || !TEXT(a.rights,1200) || !validURL(a.source)) draftIssues.push('ARTICLE_DRAFT');
  if (!isRecord(a.angle) || !area.has(a.angle.problem) || !mechanism.has(a.angle.mechanism) || !TEXT(a.angle.effect,200) || !TEXT(a.angle.phase,100)) draftIssues.push('ANGLE_FIELDS');
  if (!isRecord(a.novelty) || !['not_found','known_duplicate','unchecked'].includes(a.novelty.state) || !TEXT(a.novelty.note,1800)) draftIssues.push('NOVELTY_NOT_LOGGED');
  if (a.novelty?.state==='known_duplicate' && !validURL(a.novelty.url)) draftIssues.push('DUPLICATE_REFERENCE');
  const claims=Array.isArray(a.claims) ? a.claims : [];
  if (!claims.length || claims.length>12 || new Set(claims.map(c=>c?.id)).size!==claims.length) draftIssues.push('CLAIM_REGISTER');
  for (const c of claims) for (const x of claimProblems(c)) draftIssues.push(`${TEXT(c?.id,30)?c.id:'claim'}:${x}`);
  if (a.format==='single-play' && claims.some(c=>c?.scope!=='instance')) draftIssues.push('FORMAT_SCOPE');
  if (a.format==='before-after' && !claims.some(c=>c?.scope==='change')) draftIssues.push('FORMAT_SCOPE');
  if (a.format==='multi-match' && !claims.some(c=>c?.scope==='study')) draftIssues.push('FORMAT_SCOPE');
  const digest=fingerprint(a);
  if (a.novelty?.state==='known_duplicate' && validURL(a.novelty.url)) return { state:'HOLD_DUPLICATE', fingerprint:digest, blockers:[...draftIssues,'EXISTING_ANGLE_REVIEW'] };
  if (a.purpose==='calibration') return {state:'CALIBRATION_ONLY',fingerprint:digest,blockers:[...draftIssues,'ARCHIVE_NOT_FOR_PUBLICATION']};
  draftIssues.push(...nominationIssues(a,now));
  if (a.novelty?.state!=='not_found') draftIssues.push('NOVELTY_PENDING');
  if (draftIssues.length) return {state:'NEEDS_WORK',fingerprint:digest,blockers:draftIssues};
  const writer=person(a.writer), reviewer=person(a.review?.by), approver=person(a.approval?.by);
  if (!writer) sigIssues.push('WRITER_MISSING');
  if (!reviewer || writer===reviewer || !date(a.review?.on) || a.review?.fingerprint!==digest || !blocks.every(x=>a.review?.checks?.[x]===true)) sigIssues.push('SECOND_REVIEW_MISSING_OR_STALE');
  const signed = a.review?.claims;
  if (!isRecord(signed) || Object.keys(signed).length!==claims.length || !claims.every(c=>Object.hasOwn(signed,c.id)&&signed[c.id]==='verified')) sigIssues.push('CLAIM_REVIEW_INCOMPLETE');
  if (!approver || approver===writer || !date(a.approval?.on) || a.approval?.on<a.review?.on || a.approval?.fingerprint!==digest || a.approval?.reviewFingerprint!==reviewFingerprint(a.review) || a.approval?.decision!=='approve') sigIssues.push('APPROVAL_MISSING_OR_STALE');
  const matchDay=editorialDay(instant(a.fixture.finishedAt));
  if ([a.review?.on,a.approval?.on].some(on=>date(on) && on!==matchDay)) sigIssues.push('SAME_DAY_SIGNOFF_REQUIRED');
  return {state:sigIssues.length?'PENDING_HUMAN':'RECORDED_FOR_EDITORIAL_REVIEW',fingerprint:digest,blockers:sigIssues};
}
export function runLedger(ledger) {
  if (ledger?.standard !== VERSION || !Array.isArray(ledger?.entries) || ledger.entries.length!==10 || !ledger.entries.every((item,i)=>item?.id===`T${String(i+1).padStart(2,'0')}`)) throw new Error('Ledger must retain slots T01–T10 in order for standard 2.1');
  return ledger.entries.map(item=>({id:item.id,...(Object.keys(item).length===1 ? {state:'EMPTY',blockers:[]} : inspect(item))}));
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  try {
    const ledger=JSON.parse(readFileSync(new URL('./ledger.json',import.meta.url),'utf8'));
    const result=runLedger(ledger);
    console.log(JSON.stringify({standard:VERSION,publication:'not-enabled',result},null,2));
    if (process.env.GITHUB_STEP_SUMMARY) {
      const lines=['## Tactical editorial pilot v2.1','Preview only. No credentials, no post creation or update. A recorded sign-off does not authenticate people.','','| Slot | State |','|---|---|',...result.map(r=>`| ${r.id} | ${r.state} |`)];
      appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
    }
  } catch(e) { console.error(e.message); process.exitCode=1; }
}
