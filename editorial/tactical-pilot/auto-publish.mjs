import { pathToFileURL } from 'node:url';
import { setTimeout as sleepMs } from 'node:timers/promises';
import { editorialDay } from './gate.mjs';
import { endingIssue } from './auto-ending.mjs';
import { angleOverlap, evidenceIssue } from './auto-evidence.mjs';
import { DEFAULT_BLOG_ID, getAccessToken } from '../../korova-tactics-publish.mjs';
import { domainInfo, findMatchSpecificSources } from '../../korova-tactics-sources.mjs';
import { analyzeMatchWithCloudflare } from '../../korova-tactics-cloudflare.mjs';
import { analyzeMatchWithNvidia } from '../../korova-tactics-nim.mjs';
import { renderAutomaticTactical } from './auto-render.mjs';
import { verifyMatchArticle } from '../../korova-match-guard.mjs';
import { fixtureIdentityIssue } from '../../korova-fixture-identity.mjs';
import { claimTacticalDay } from './auto-night-claim.mjs';

const WORKER='https://api.korova.dpdns.org/';
const BLOGGER=`https://www.googleapis.com/blogger/v3/blogs/${DEFAULT_BLOG_ID}/posts`;
const LABEL='تحليل-تكتيكي';
const marker='KOROVA_TACTICAL_AUTOMATIC:v1';
const idOf=m=>String(m?.id??m?.event_key??'');
const score=v=>/^(?:\d|[1-4]\d|50)$/.test(String(v));
const kickoff=m=>{const t=String(m?.time??'');return /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/.test(t)?Date.parse(`${t}+01:00`):NaN;};
const key=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').replace(/[إأآ]/g,'ا').replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
const safeCode=x=>typeof x==='string'&&/^[A-Z][A-Z_0-9]{1,70}$/.test(x)?x:'UNKNOWN_ERROR';
function fail(code){throw Object.assign(new Error(code),{code});}
function shiftDay(day,delta){const d=new Date(`${day}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+delta);return d.toISOString().slice(0,10);}
function clockAllows(now,day,allowNextMorning=false){
 const cur=editorialDay(now),next=editorialDay(now+60_000);
 if(cur===day&&next===day)return true;
 return allowNextMorning&&cur===shiftDay(day,1)&&next===cur;
}
export function currentFinal(m,day,now,listing=false){
 return /^\d{1,16}$/.test(idOf(m))&&m?.date===day&&String(m.status).toLowerCase()==='finished'&&
 (/^(?:ft|full time|finished|انتهت المباراة|انتهت)$/i.test(String(m.status_text??'').trim())||
 (listing&&/^(?:FT|Finished) awarded$/.test(String(m.status_text??''))))&&!m.aet&&!m.penalty_score&&
 [m.home,m.away,m.league_name].every(x=>typeof x==='string'&&x.trim())&&key(m.home)!==key(m.away)&&
 score(m.home_score)&&score(m.away_score)&&editorialDayIfLocal(m,day,now)&&!fixtureIdentityIssue(m,idOf(m));
}
function editorialDayIfLocal(m,day,now){const t=kickoff(m);return Number.isFinite(t)&&t<=now&&editorialDay(t)===day;}
function exactDetails(row,m,day,now){return currentFinal(m,day,now)&&idOf(row)===idOf(m)&&kickoff(row)===kickoff(m)&&
 ['home','away','league_name','home_score','away_score'].every(k=>key(row[k])===key(m[k]));}
function timed(fetchImpl,ms){return (url,opts={})=>fetchImpl(url,{...opts,redirect:'error',signal:opts.signal?AbortSignal.any([opts.signal,AbortSignal.timeout(ms)]):AbortSignal.timeout(ms)});}
async function json(fetcher,url,options={}){const r=await fetcher(url,options);if(!r.ok)fail(`HTTP_${r.status}`);try{return await r.json();}catch{fail('JSON_UNCONFIRMED');}}
const matchURL=(type,key,val)=>{const u=new URL(WORKER);u.searchParams.set('type',type);u.searchParams.set(key,val);return u;};
async function publishedState(fetcher,headers){
 const posts=[],ids=new Set(),cursors=new Set();let pageToken;
 for(let i=0;i<30;i++){
  const u=new URL(BLOGGER);for(const status of ['LIVE','DRAFT','SCHEDULED'])u.searchParams.append('status',status);
  for(const [k,v] of Object.entries({view:'ADMIN',labels:LABEL,fetchBodies:'true',orderBy:'PUBLISHED',maxResults:'50'}))u.searchParams.set(k,v);
  if(pageToken)u.searchParams.set('pageToken',pageToken);
  const result=await json(fetcher,u,{headers});
  if(result?.kind!=='blogger#postList'||(result.items!=null&&!Array.isArray(result.items)))fail('BLOGGER_LIST_UNCONFIRMED');
  for(const post of result.items??[]){
   if(!post?.id||typeof post.content!=='string'||typeof post.title!=='string'||!['LIVE','DRAFT','SCHEDULED'].includes(post.status))fail('BLOGGER_LIST_INCOMPLETE');
   if(!ids.has(post.id)){ids.add(post.id);posts.push(post);}
  }
  pageToken=result.nextPageToken;if(!pageToken)return posts;
  if(typeof pageToken!=='string'||cursors.has(pageToken))fail('BLOGGER_LIST_PAGINATION');cursors.add(pageToken);
 }
 fail('BLOGGER_LIST_LIMIT');
}
function exists(posts,m,day){
 const id=idOf(m),pattern=new RegExp(`(?:korova-match:${id}\\s*-->|KOROVA_TACTICS_MATCH_ID:${id};)`);
 return posts.some(p=>pattern.test(p.content)||((p.status!=='LIVE'||String(p.published??'').slice(0,10)===day)&&key(p.title).includes(key(m.home))&&key(p.title).includes(key(m.away))));
}
function recentAngle(posts,article){
 const live=posts.filter(p=>p.status==='LIVE').slice(0,12);
 const angle=article.title_angle.trim();
 return live.some((p,i)=>{
  const metadata=p.content.match(/KOROVA_TACTICAL_AUTOMATIC:v1; axis:([a-z]+);\s*-->/);
  const old=metadata?p.title.split(' | ').at(-1):p.title;
  return key(angle)===key(old)||angleOverlap(angle,old)||(i<3&&metadata?.[1]===article.axis);
 });
}
function exactSources(result){return (result?.results??[]).filter(s=>{
 try{const u=new URL(s.url);return u.protocol==='https:'&&!u.username&&!u.password&&!!domainInfo(s.url,true)&&s.type==='analysis'&&s.contentAvailable===true&&
  ['date','publication-date'].includes(s.matchBasis)&&typeof s.body==='string'&&s.body.length>=800;}
 catch{return false;}
}).slice(0,5);}
const providerFor=env=>{const v=String(env.AI_PROVIDER||'cloudflare').trim().toLowerCase();if(v==='cloudflare')return analyzeMatchWithCloudflare;if(v==='nvidia')return analyzeMatchWithNvidia;fail('AI_PROVIDER_INVALID');};
const stop=(reason,extra={})=>({published:false,reason,...extra});
const NIGHT_FIXTURE_LIMIT=8;
const MANUAL_FIXTURE_LIMIT=12;
// Interleave competitions: no same-league cluster should consume the whole search budget.
export function interleaveTacticalFixtures(rows){
 const groups=new Map();
 for(const row of rows){const name=key(row.league_name);if(!groups.has(name))groups.set(name,[]);groups.get(name).push(row);}
 const priority=league=>/دوريابطالاوروبا|championsleague|كاسالعالم|worldcup/.test(league)?0:
  /الدوريالانجليزيالممتاز|الدوريالاسباني|الدوريالايطالي|الدوريالفرنسي|الدوريالالماني|premierleague|laliga|seriea|bundesliga|ligue1/.test(league)?1:2;
 const buckets=[...groups].sort((a,b)=>priority(a[0])-priority(b[0]));
 const ordered=[];
 for(let i=0;buckets.some(([,items])=>i<items.length);i++)for(const [,items] of buckets)if(items[i])ordered.push(items[i]);
 return ordered;
}
function lookupStats(found){
 if(!found?.diagnostics)return {};
 const n=x=>Number.isSafeInteger(x)&&x>=0?Math.min(x,1000):0;
 const d=found.diagnostics;
 return {search:{requests:n(found.queries),requestErrors:n(found.errors),returned:n(d.returned),exactMatches:n(d.matchMatched),fullTactical:n(found.results?.filter?.(s=>s.type==='analysis'&&s.contentAvailable===true).length),...(found.direct?{guardianDirect:safeCode(String(found.direct).toUpperCase())}:{}),...(found.skyDirect?{skyItaliaDirect:safeCode(String(found.skyDirect).toUpperCase())}:{}),...(found.italpressDirect?{italpressDirect:safeCode(String(found.italpressDirect).toUpperCase())}:{})}};
}
export async function autoPublish({env={},mode='preview',clock=Date.now,fetchImpl=fetch,lookup=findMatchSpecificSources,analyze,render=renderAutomaticTactical,guard=verifyMatchArticle,claim,nightOffset,searchUntil=Infinity,targetDay}={}){
 if(!['preview','apply'].includes(mode))fail('BAD_MODE');
 if(mode==='apply'&&env.KOROVA_TACTICAL_AUTO_PAUSE==='1')return stop('PAUSED');
 const request=timed(fetchImpl,16_000), modelRequest=timed(fetchImpl,50_000);
 const now=clock(),today=editorialDay(now),day=targetDay||today,allowNextMorning=Boolean(targetDay&&targetDay!==today);
 if(!clockAllows(now,day,allowNextMorning))return stop('MIDNIGHT_CUTOFF');
 const listing=await json(request,matchURL('matches','date',day));
 if(listing?.success!==true||listing.date!==day||!Array.isArray(listing.matches))fail('WORKER_LIST_UNCONFIRMED');
 const rows=[...new Map(listing.matches.filter(m=>currentFinal(m,day,now,true)).map(m=>[idOf(m),m])).values()].sort((a,b)=>kickoff(b)-kickoff(a)||idOf(a).localeCompare(idOf(b)));
 if(!rows.length)return stop('NO_SAME_DAY_FINALS',{day});
 if(!env.TAVILY_API_KEY&&lookup===findMatchSpecificSources)fail('TAVILY_KEY_MISSING');
 const writer=analyze??providerFor(env);
 let headers,posts=[];
 if(mode==='apply'){
  const token=await getAccessToken(env,request);
  headers={authorization:`Bearer ${token}`,'content-type':'application/json'};
  posts=await publishedState(request,headers);
 }
 const remaining=interleaveTacticalFixtures(rows.filter(m=>!exists(posts,m,day)));
 if(!remaining.length)return stop('ALREADY_PUBLISHED',{day});
 // A bounded manual search can reach candidates beyond the first few matches.
 const batch=nightOffset==null?MANUAL_FIXTURE_LIMIT:NIGHT_FIXTURE_LIMIT;
 const start=(nightOffset??0)%remaining.length;
 const errors=[],directCache=new Map();
 for(const row of [...remaining.slice(start),...remaining.slice(0,start)].slice(0,batch)){
  if(clock()>=searchUntil)break;
  const matchId=idOf(row), skip=(code,extra={})=>errors.push({matchId,code,...extra});
  if(!clockAllows(clock(),day,allowNextMorning))return stop('MATCH_DAY_EXPIRED_BEFORE_WRITE',{day,errors});
  let title,content;
  try{
   const d=await json(request,matchURL('details','matchId',matchId));const m=d?.match;
   if(d?.success!==true||!exactDetails(row,m,day,clock())){skip('FIXTURE_FACTS_MISMATCH');continue;}
   const found=await lookup(m,{apiKey:env.TAVILY_API_KEY,fetchImpl:request,automatic:true,allowNextDay:allowNextMorning,directNow:clock(),directCache});const results=exactSources(found);
   if(found.status==='search_failed'){skip('SOURCE_SEARCH_FAILED',lookupStats(found));continue;}
   if(!results.length){skip('NO_EXACT_TACTICAL_SOURCE',lookupStats(found));continue;}
   const sources={...found,results};
   const analysis=await writer(m,sources,{env,fetchImpl:modelRequest,automatic:true});
   const issue=evidenceIssue(analysis,new Map(results.map(s=>[s.url,s])),m);
   if(issue){skip(issue);continue;}
   const finalIssue=endingIssue(analysis);
   if(finalIssue){skip(finalIssue);continue;}
   if(recentAngle(posts,analysis)){skip('RECENT_SAME_ANGLE');continue;}
   const article=render(m,{sourceLookup:sources,tacticalAnalysis:analysis});
   if(article.articleType!=='tactical'||!article.content?.includes(`<!-- korova-match:${matchId} -->`)||guard({match:m,html:article.content}).checks?.some(x=>x.severity==='fail'&&!x.pass)){skip('MATCH_ARTICLE_GUARD');continue;}
   title=`${m.home} × ${m.away} | ${analysis.title_angle.trim()}`;
   content=`<!-- ${marker}; axis:${analysis.axis}; -->\n${article.content}`;
  }catch(e){skip(safeCode(e?.code??e?.message));continue;}
  if(mode==='preview')return stop('PREVIEW_READY',{day,matchId,title});
  // Re-scan close to the write: another publisher or an editor may have just added the match.
  const justBefore=await publishedState(request,headers);
  if(exists(justBefore,row,day)){skip('TACTICAL_POST_EXISTS');continue;}
  if(recentAngle(justBefore,{title_angle:title.split(' | ').at(-1),axis:content.match(/axis:([a-z]+)/)?.[1]})){skip('RECENT_SAME_ANGLE');continue;}
  if(!clockAllows(clock(),day,allowNextMorning))return stop('MATCH_DAY_EXPIRED_BEFORE_WRITE',{day,matchId});
  if(claim){
   const held=await claim(day);
   if(!held)return stop('TACTICAL_DAY_ALREADY_CLAIMED',{day,matchId});
   if(!clockAllows(clock(),day,allowNextMorning))return stop('MATCH_DAY_EXPIRED_BEFORE_WRITE',{day,matchId});
  }
  let created,saved;
  try{
   // Exactly one create. Do not retry or try another candidate after an ambiguous response.
   created=await json(request,`${BLOGGER}?isDraft=false`,{method:'POST',headers,body:JSON.stringify({kind:'blogger#post',title,content,labels:[LABEL,'مقالات','KOROVA أصلي']})});
   if(!/^\d{1,30}$/.test(String(created?.id)))fail('POST_ID_UNCONFIRMED');
   saved=await json(request,`${BLOGGER}/${created.id}?view=ADMIN&fetchBody=true`,{headers});
   const publicURL=new URL(saved.url);
   if(publicURL.origin!=='https://korovasa.blogspot.com'||publicURL.username||publicURL.password||!/^\/\d{4}\/\d{2}\/[^/]+\.html$/.test(publicURL.pathname)||saved.id!==created.id||saved.status!=='LIVE'||saved.title!==title||!saved.labels?.includes(LABEL)||!saved.content?.includes(`<!-- korova-match:${matchId} -->`)||!saved.content?.includes(`<!-- ${marker};`))fail('LIVE_POST_UNCONFIRMED');
   const publicResult=await request(publicURL.origin+publicURL.pathname);
   if(!publicResult.ok)fail('PUBLIC_URL_UNCONFIRMED');
   return {published:true,matchId,title,url:publicURL.origin+publicURL.pathname};
  }catch(e){return stop('WRITE_SENT_UNCONFIRMED',{attempted:true,day,matchId,code:safeCode(e?.code)});}
 }
 const sourceUnavailable=errors.length>0&&errors.every(x=>x.code==='SOURCE_SEARCH_FAILED');
 return stop(sourceUnavailable?'TACTICAL_SOURCE_SERVICE_FAILED':'NO_VERIFIED_NEW_ANALYSIS',{day,errors});
}
// One scheduled run with a bounded follow-up; never re-send after a write or an ambiguous response.
const nightRetryReasons = new Set(['NO_SAME_DAY_FINALS','NO_VERIFIED_NEW_ANALYSIS']);
export async function autoPublishNightly({env={},clock=Date.now,sleep=sleepMs,run=autoPublish,claim,backup=false}={}){
 const started=clock(), today=editorialDay(started);
 if(env.KOROVA_TACTICAL_AUTO_PAUSE==='1')return stop('PAUSED',{day:today});
 // Catch-up window (00:00-14:00 Algeria): absorbs GitHub Actions cron delays pushing
 // evening runs past midnight (e.g. 01:00-04:00) AND picks up overnight verified analyses.
 const catchupStart=Date.parse(`${today}T00:00:00+01:00`);
 const catchupEnd=Date.parse(`${today}T14:00:00+01:00`);
 if(started>=catchupStart&&started<=catchupEnd){
  const yesterday=shiftDay(today,-1);
  return run({env,clock,mode:'apply',claim,targetDay:yesterday,nightOffset:backup?NIGHT_FIXTURE_LIMIT:0,searchUntil:started+45*60_000});
 }
 // Evening window (queued from 22:35, checks 23:00-23:55 Algeria) to absorb GitHub cron delays.
 const at=Date.parse(`${today}T23:00:00+01:00`);
 const last=at+55*60_000;
 const windowOpen=()=>{const t=clock();return editorialDay(t)===today&&t>=at&&t<=last;};
 if(started<at-25*60_000||started>last)return stop('SCHEDULE_OUTSIDE_ALGERIA_WINDOW',{day:today});
 if(started<at)await sleep(at-started);
 if(!windowOpen())return stop('SCHEDULE_OUTSIDE_ALGERIA_WINDOW',{day:today});
 const first=await run({env,clock,mode:'apply',claim,nightOffset:backup?NIGHT_FIXTURE_LIMIT:0,searchUntil:at+58*60_000});
 if(backup)return first;
 if(first.published||first.attempted||!nightRetryReasons.has(first.reason))return first;
 const next=Math.max(at+20*60_000,clock()+6*60_000);
 if(next>last)return first;
 await sleep(Math.max(0,next-clock()));
 if(!windowOpen())return first;
 const second=await run({env,clock,mode:'apply',claim,nightOffset:NIGHT_FIXTURE_LIMIT,searchUntil:at+58*60_000});
 return {...second,priorCheck:{reason:first.reason,day:first.day??today,errors:first.errors??[]}};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const mode=process.argv[2],env=process.env;
 const claim=day=>claimTacticalDay(day,{env});
 const run=mode==='nightly'?autoPublishNightly({env,claim,backup:env.KOROVA_TACTICAL_BACKUP==='1'}):autoPublish({mode,env,claim});
 run.then(result=>{
  console.log(JSON.stringify(result));if(!result.published&&(result.attempted||result.reason==='TACTICAL_SOURCE_SERVICE_FAILED'))process.exitCode=1;
 }).catch(e=>{console.error(JSON.stringify({published:false,reason:safeCode(e?.code??e?.message)}));process.exitCode=1;});
}
