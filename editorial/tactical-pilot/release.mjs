import { createHash } from 'node:crypto';
import { readFileSync, appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { editorialDay, inspect } from './gate.mjs';
import { DEFAULT_BLOG_ID, getAccessToken } from '../../korova-tactics-publish.mjs';
import { fixtureIdentityIssue } from '../../korova-fixture-identity.mjs';

const WORKER='https://api.korova.dpdns.org/';
const BLOGGER=`https://www.googleapis.com/blogger/v3/blogs/${DEFAULT_BLOG_ID}/posts`;
const LABEL='تحليل-تكتيكي';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=s=>String(s??'').normalize('NFKC').replace(/[\p{M}\p{Cf}]/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim().toLowerCase();
const normalizeHtml=s=>String(s??'').replace(/\r\n/g,'\n').trim();
const https=s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
const integer=x=>Number.isInteger(x)&&x>=0&&x<=50;
function fail(code){const e=new Error(code);e.code=code;throw e;}
function sameMoment(e,now){const t=Date.parse(e.fixture?.finishedAt);return Number.isFinite(now)&&Number.isFinite(t)&&t<=now&&editorialDay(t)===editorialDay(now);}
function beforeMidnight(e,now){return sameMoment(e,now)&&editorialDay(now)===editorialDay(now+60_000);}
function angleDigest(e){return createHash('sha256').update([e.angle.problem,e.angle.mechanism,e.angle.effect].map(key).join('|')).digest('hex');}
function cite(e,ids){return ids.map(id=>{const c=e.claims.find(x=>x.id===id);return c.evidence.map(v=>`<a href="${esc(v.url)}" rel="noopener noreferrer">${esc(v.publisher)} — ${esc(v.locator)}</a>`).join(' · ');}).join(' · ');}
function releaseFields(e){
 if (!/^\d{1,16}$/.test(e.fixture?.matchId||'')||!https(e.fixture.finishSource)||typeof e.fixture.finishLocator!=='string'||!e.fixture.finishLocator.trim()||e.fixture.finishLocator.length>500||!integer(e.fixture?.homeScore)||!integer(e.fixture?.awayScore)||!Array.isArray(e.sections)||!e.sections.length||e.sections.length>8) return false;
 if (/^(مثال تجريبي|مسودة)/.test(e.body.trim())||!e.claims.every(c=>e.sections.some(s=>Array.isArray(s?.claims)&&s.claims.includes(c.id)))) return false;
 return e.sections.every(s=>typeof s?.heading==='string'&&s.heading.trim()&&s.heading.length<=140&&typeof s.text==='string'&&s.text.trim()&&s.text.length<=3000&&Array.isArray(s.claims)&&s.claims.length>0&&new Set(s.claims).size===s.claims.length&&s.claims.every(id=>e.claims.some(c=>c.id===id)));
}
export function eligible(entry, now){
 const gate=inspect(entry,{now});
 if(gate.state!=='RECORDED_FOR_EDITORIAL_REVIEW')return {eligible:false,reason:gate.state,blockers:gate.blockers};
 if(!sameMoment(entry,now))return {eligible:false,reason:'EXPIRED_MATCH_DAY'};
 if(!beforeMidnight(entry,now))return {eligible:false,reason:'MIDNIGHT_WRITE_CUTOFF'};
 if(!releaseFields(entry))return {eligible:false,reason:'RELEASE_FIELDS_INCOMPLETE'};
 return {eligible:true,fingerprint:gate.fingerprint};
}
export function queueItem(queue, now){
 if(queue?.standard!=='2.1'||!Array.isArray(queue.entries)||queue.entries.length>1)fail('QUEUE_EXPECTS_ZERO_OR_ONE_ENTRY');
 const entry=queue.entries[0];if (!entry)return {eligible:false,reason:'EMPTY_QUEUE'};
 const result=eligible(entry,now);return result.eligible?{...result,entry}:result;
}
export function matchIssue(entry,match){
 const f=entry.fixture;return fixtureIdentityIssue(match,f.matchId)||(
  String(match?.status||'').toLowerCase()!=='finished'||/awarded|abandoned|cancelled|canceled/i.test(String(match?.status_text||''))||key(match.home)!==key(f.home)||key(match.away)!==key(f.away)||
  key(match.league_name??match.league)!==key(f.competition)||String(match.date)!==f.date||
  match.home_score==null||match.away_score==null||String(match.home_score).trim()===''||String(match.away_score).trim()===''||
  Number(match.home_score)!==f.homeScore||Number(match.away_score)!==f.awayScore?'FIXTURE_FACTS_MISMATCH':'');
}
export function renderReviewed(e, fingerprint){
 const f=e.fixture;
 const sections=e.sections.map(s=>`<section><h2>${esc(s.heading)}</h2><p>${esc(s.text).replace(/\n/g,'<br>')}</p><p><small>${cite(e,s.claims)}</small></p></section>`).join('\n');
 return `<!-- KOROVA_TACTICS_ENGINE:v1 --><!-- korova-match:${f.matchId} --><!-- KOROVA_TACTICAL_REVIEWED:v2.1; digest:${fingerprint}; angle:${angleDigest(e)} -->\n<article dir="rtl" lang="ar" style="line-height:1.95"><p>${esc(f.home)} <bdi>${f.homeScore}–${f.awayScore}</bdi> ${esc(f.away)} · ${esc(f.competition)} · ${esc(f.date)} · <a href="${esc(f.official)}" rel="noopener noreferrer">المصدر الرسمي للوقائع</a></p><p><strong>${esc(e.question)}</strong></p>${sections}</article>`;
}
async function json(url, fetchImpl, options = {}){
 const res=await fetchImpl(url,{...options,redirect:'error',signal:AbortSignal.timeout(20_000)});
 if(!res.ok)fail(`HTTP_${res.status}`);
 return res.json();
}
async function duplicate(e,token,fetchImpl){
 let pageToken='';const previous=new Set();let assessed=0;
 const id=e.fixture.matchId;
 const matchMarker=new RegExp(`(?:korova-match:${id}\\s*-->|KOROVA_TACTICS_MATCH_ID:${id};)`);
 for(let page=0;page<40;page++){
  const u=new URL(BLOGGER);
  for(const status of ['LIVE','DRAFT','SCHEDULED'])u.searchParams.append('status',status);
  for(const [k,v] of Object.entries({labels:LABEL,view:'ADMIN',fetchBodies:'true',orderBy:'PUBLISHED',maxResults:'100'}))u.searchParams.set(k,v);
  if(pageToken)u.searchParams.set('pageToken',pageToken);
  const raw=await json(u,fetchImpl,{headers:{authorization:`Bearer ${token}`}});
  if(raw?.kind!=='blogger#postList'||(raw.items!=null&&!Array.isArray(raw.items)))fail('BLOGGER_LIST_UNCONFIRMED');
  for(const post of raw.items??[]){
   if(previous.has(post.id))continue;previous.add(post.id);
   if(typeof post.content!=='string'||!post.id||!['LIVE','DRAFT','SCHEDULED'].includes(post.status))fail('BLOGGER_LIST_INCOMPLETE');
   if(matchMarker.test(post.content)||key(post.title)===key(e.title))return 'TACTICAL_POST_EXISTS';
   if(post.status==='LIVE'&&assessed++<12&&post.content.includes(` angle:${angleDigest(e)} `))return 'RECENT_SAME_ANGLE';
  }
  if(!raw.nextPageToken)return '';
  if(raw.nextPageToken===pageToken)fail('BLOGGER_PAGINATION_REPEATED');
  pageToken=raw.nextPageToken;
 }
 fail('BLOGGER_PAGINATION_LIMIT');
}
export async function release({queue, mode='preview', clock=Date.now, fetchImpl=fetch, env={}}){
 const candidate=queueItem(queue,clock());
 if(!candidate.eligible)return {...candidate,published:false};
 const {entry:e,fingerprint}=candidate;
 if(mode!=='apply')return {eligible:true,published:false,reason:'PREVIEW_READY',matchId:e.fixture.matchId};
 if(env.KOROVA_TACTICAL_REVIEW_REQUIRED!=='1'||env.KOROVA_TACTICAL_ENV_ENABLE!=='1')fail('TACTICAL_PRODUCTION_DISABLED');
 const u=new URL(WORKER);u.searchParams.set('type','details');u.searchParams.set('matchId',e.fixture.matchId);
 const m=await json(u,fetchImpl);const issue=matchIssue(e,m?.match??m?.data?.match??m);if(issue)fail(issue);
 const token=await getAccessToken(env,(url,init)=>fetchImpl(url,{...init,redirect:'error',signal:AbortSignal.timeout(20_000)}));
 const found=await duplicate(e,token,fetchImpl);if(found)return {eligible:true,published:false,reason:found,matchId:e.fixture.matchId};
 if(!beforeMidnight(e,clock()))return {eligible:false,published:false,reason:'MATCH_DAY_EXPIRED_BEFORE_WRITE'};
 const content=renderReviewed(e,fingerprint);
 const headers={authorization:`Bearer ${token}`,'content-type':'application/json'};
 // A network/HTTP error can be ambiguous. Never repeat POST here; the next run scans first.
 const created=await json(`${BLOGGER}?isDraft=false`,fetchImpl,{method:'POST',headers,body:JSON.stringify({kind:'blogger#post',title:e.title,content,labels:[LABEL,'مقالات','KOROVA أصلي']})});
 if(!/^\d+$/.test(String(created?.id)))fail('BLOGGER_WRITE_SENT_BUT_UNCONFIRMED');
 const saved=await json(`${BLOGGER}/${created.id}?view=ADMIN&fetchBody=true`,fetchImpl,{headers});
 let url;
 try {url=new URL(saved.url);}catch{fail('BLOGGER_WRITE_SENT_BUT_UNCONFIRMED');}
 if(saved.id!==created.id||saved.status!=='LIVE'||url.hostname!=='korovasa.blogspot.com'||saved.title!==e.title||!saved.labels?.includes(LABEL)||normalizeHtml(saved.content)!==normalizeHtml(content))fail('BLOGGER_WRITE_SENT_BUT_UNCONFIRMED');
 return {eligible:true,published:true,url:`https://${url.hostname}${url.pathname}`,matchId:e.fixture.matchId};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const command=process.argv[2];
 const queue=JSON.parse(readFileSync(new URL('./production-queue.json',import.meta.url),'utf8'));
 release({queue,mode:command,env:process.env}).then(result=>{
  console.log(JSON.stringify(result));
  if(command==='preview'&&process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,`ready=${result.eligible?'true':'false'}\n`);
 }).catch(e=>{ console.error(e.code??'TACTICAL_RELEASE_FAILED');process.exitCode=1; });
}
