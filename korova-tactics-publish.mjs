import { fixtureIdentityIssue } from './korova-fixture-identity.mjs';
import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { renderTacticalArticle } from './korova-tactics-render.mjs';
import { verifyMatchArticle } from './korova-match-guard.mjs';
import { findMatchSpecificSources } from './korova-tactics-sources.mjs';
import { analyzeMatchWithNvidia } from './korova-tactics-nim.mjs';
import { analyzeMatchWithCloudflare, DEFAULT_MODEL as CLOUDFLARE_DEFAULT_MODEL } from './korova-tactics-cloudflare.mjs';
export const DEFAULT_BLOG_ID='5853455550669758392';
function configuredAnalyzer(env){const provider=String(env.AI_PROVIDER||'cloudflare').trim().toLowerCase();if(provider==='cloudflare')return analyzeMatchWithCloudflare;if(provider==='nvidia')return analyzeMatchWithNvidia;throw fail('AI_PROVIDER_INVALID',`Unsupported AI_PROVIDER "${provider}". Use cloudflare or nvidia.`);}
function configuredModel(env){const provider=String(env.AI_PROVIDER||'cloudflare').trim().toLowerCase();return provider==='nvidia'?(env.NVIDIA_MODEL||env.NVIDIA_AI_MODEL||'nvidia/nemotron-3-ultra-550b-a55b'):(env.CLOUDFLARE_MODEL||CLOUDFLARE_DEFAULT_MODEL);}
const API='https://www.googleapis.com/blogger/v3';
function fail(code,message){const x=new Error(message);x.code=code;return x;}
async function jsonResponse(res,code){let data;try{data=await res.json();}catch{data={};}if(!res.ok)throw fail(code,`${res.status}: ${data?.error?.message||JSON.stringify(data).slice(0,350)}`);return data;}
export async function getAccessToken(env=process.env,fetchImpl=fetch){const {GOOGLE_CLIENT_ID:id,GOOGLE_CLIENT_SECRET:secret,GOOGLE_REFRESH_TOKEN:refresh}=env;if(!id||!secret||!refresh)throw fail('GOOGLE_OAUTH_ENV_MISSING','Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REFRESH_TOKEN.');const r=await fetchImpl('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:id,client_secret:secret,refresh_token:refresh,grant_type:'refresh_token'})});const d=await jsonResponse(r,'GOOGLE_TOKEN_FAILED');if(!d.access_token)throw fail('GOOGLE_TOKEN_MISSING','OAuth response did not include access_token.');return d.access_token;}
async function listTacticalPosts(blogId,token,fetchImpl){const all=new Map();for(const label of ['تحليل-تكتيكي','تقرير-مباراة']){let pageToken='';for(let page=0;page<20;page++){const u=new URL(`${API}/blogs/${encodeURIComponent(blogId)}/posts`);u.searchParams.set('status','LIVE');u.searchParams.set('labels',label);u.searchParams.set('maxResults','100');u.searchParams.set('fetchBodies','true');if(pageToken)u.searchParams.set('pageToken',pageToken);const r=await postWithRetry(u,{method:'GET',headers:{authorization:`Bearer ${token}`}},fetchImpl,'BLOGGER_LIST_FAILED',4);const d=await jsonResponse(r,'BLOGGER_LIST_FAILED');for(const post of d.items||[])all.set(String(post.id),post);pageToken=d.nextPageToken||'';if(!pageToken)break;}}return [...all.values()];}
function postIdFromContent(posts,id){const escaped=String(id).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const re=new RegExp(`(?:korova-match:${escaped}\\s*-->|KOROVA_TACTICS_MATCH_ID:${escaped};)`);return posts.find(p=>re.test(p.content||''))||null;}
const RETRYABLE=/\b(429|500|502|503|504)\b/;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function retryAfterMs(res,attempt){
 const h=res?.headers?.get?res.headers.get('retry-after'):null;
 const sec=Number(h);
 if(Number.isFinite(sec)&&sec>0)return Math.min(sec*1000,60000);
 return Math.min(1000*2**attempt,30000); // 1s,2s,4s,8s,16s,30s
}
// Publishes with throttle-aware retry. Blogger quota errors (429) are transient:
// they clear within seconds, so back off and re-POST instead of dropping the match.
export async function postWithRetry(url,init,fetchImpl,code,maxAttempts=6,onWait){
 for(let attempt=0;;attempt++){
  const res=await fetchImpl(url,init);
  if(res.ok)return res;
  let data={};try{data=await res.clone().json();}catch{}
  const msg=`${res.status}: ${data?.error?.message||JSON.stringify(data).slice(0,350)}`;
  // A create returning 5xx may already have committed; only retry an explicit rate-limit rejection.
  const retryable=String(init?.method||'').toUpperCase()==='POST' ? res.status===429 : RETRYABLE.test(String(res.status));
  if(!retryable||attempt>=maxAttempts-1){const e=fail(code,msg);e.status=res.status;throw e;}
  const wait=retryAfterMs(res,attempt);
  if(onWait)onWait({attempt:attempt+1,status:res.status,waitMs:wait});
  await sleep(wait);
 }
}

// Repeat only the read-only match request, never the Blogger write here.
export async function readMatchWorker(url, fetchImpl, code, wait=sleep){
 for(let attempt=0;attempt<3;attempt++){
  let response;
  try{response=await fetchImpl(url,{signal:AbortSignal.timeout(20000)});}
  catch(err){if(attempt===2)throw fail(code,`Worker network error: ${err?.message||err}`);await wait(1000*2**attempt);continue;}
  if(!response.ok && RETRYABLE.test(String(response.status)) && attempt<2){
   const delay=Math.min(retryAfterMs(response,attempt),10000);
   try{await response.body?.cancel();}catch{}
   await wait(delay);continue;
  }
  return jsonResponse(response,code);
 }
}

const MAJOR_LEAGUE_IDS=new Set([
 '47','87','55','54','53','152','302','175','168',
 '516','536','519','530','544','535','538',
 '42','73','10216','74','526','9468','525','45','299','78',
 '28','1','29','17','290','15','10242','329','9806','9807','9808','9809',
 '10195','10196','10197','10198','10199','10200','10607','10608','10609',
 '132','133','247','138','139','141','222','209','8924','134','207','9942'
]);
const MAJOR_LEAGUE_RX=/premier league|la ?liga|serie a|bundesliga|ligue 1|champions league|europa league|conference league|world cup|euro 20|afcon|copa am[eé]rica|asian cup|arab cup|gulf cup|nations league|libertadores|sudamericana|club world cup|fa cup|efl cup|carabao|copa del rey|coppa italia|dfb[- ]pokal|coupe de france|super cup|supercopa|الدوري الإنجليزي الممتاز|الدوري الإسباني|الدوري الإيطالي|الدوري الألماني|الدوري الفرنسي|الدوري الجزائري|الدوري السعودي|الدوري المصري|الدوري المغربي|الدوري التونسي|الدوري القطري|الدوري الإماراتي|دوري أبطال|الدوري الأوروبي|دوري المؤتمر|الكونفدرالية|ليبرتادوريس|سود أمريكانا|كأس العالم|كأس أمم|كوبا أمريكا|كأس آسيا|كأس العرب|كأس الخليج|دوري الأمم|تصفيات|كأس الاتحاد الإنجليزي|كأس الرابطة الإنجليزية|كأس ملك إسبانيا|كأس إيطاليا|كأس ألمانيا|كأس فرنسا|كأس خادم الحرمين|كأس الملك السعودي|السوبر/i;
export function isMajorCompetition(match){
 const id=String(match?.league_key??match?.league_id??match?.leagueId??'').trim();
 if(id&&MAJOR_LEAGUE_IDS.has(id))return true;
 const name=String(match?.league_name??match?.league??'').trim();
 return Boolean(name&&MAJOR_LEAGUE_RX.test(name));
}
export function hasRichMatchData(match){
 const stats=Array.isArray(match?.statistics)?match.statistics.filter(s=>s&&(s.home!=null||s.away!=null)&&(String(s.home).trim()!==''||String(s.away).trim()!=='')):[];
 if(stats.length>=4)return true;
 const lu=match?.lineups||{};
 const hXi=((lu.home_team||lu.home||{}).starting_lineups||[]).length;
 const aXi=((lu.away_team||lu.away||{}).starting_lineups||[]).length;
 return (hXi+aXi)>=18;
}
function isUpToDatePost(post){
 if(!post)return false;
 const c=String(post.content||'');
 if(!/KOROVA_TACTICS_ENGINE:v1/.test(c))return false;
 const isQuick=/KOROVA_QUICK_REPORT:/.test(c)||(Array.isArray(post.labels)&&post.labels.includes('تقرير-مباراة'));
 if(isQuick&&!/KOROVA_QUICK_REPORT:rich-v2/.test(c))return false;
 return true;
}

export async function publishTacticalMatch({matchId,env=process.env,fetchImpl=fetch,workerUrl,blogId,createIfMissing=true,updateExisting=true,requireRichData=false,summaryPath,findSourcesImpl=findMatchSpecificSources,analyzeImpl,onRateLimit,batchState}={}){
 if(!matchId)throw fail('MATCH_ID_REQUIRED','Provide a real matchId.');
 const worker=(workerUrl||env.KOROVA_WORKER_URL||'https://korovasa.hakimziour762.workers.dev').replace(/\/$/,'');
 const detailsUrl=`${worker}/?type=details&matchId=${encodeURIComponent(matchId)}`;
 const payload=await readMatchWorker(detailsUrl,fetchImpl,'MATCH_FETCH_FAILED');const match=payload.match||payload.data?.match||payload;
 const issue=fixtureIdentityIssue(match,matchId);
 if(issue)throw fail(issue,`Worker fixture identity failed (${matchId}): ${issue}`);
 if(requireRichData&&!hasRichMatchData(match))return {ok:true,skipped:true,published:false,updated:false,reason:'SKIPPED_LOW_DATA',matchId:String(matchId)};
 // Check Blogger credentials before paying for a model completion; no Blogger write happens until all analysis succeeds.
 const bId=blogId||env.BLOGGER_BLOG_ID||DEFAULT_BLOG_ID;const token=batchState?.token??await getAccessToken(env,fetchImpl);
 let sourceLookup;try{sourceLookup=await findSourcesImpl(match,{apiKey:env.TAVILY_API_KEY,fetchImpl});}catch(error){sourceLookup={status:'search_failed',provider:'Tavily Search',results:[],error:String(error.message||error).slice(0,180)};}
 const hasFullTacticalText=(sourceLookup.results||[]).some(source=>source.contentAvailable===true&&(source.type==='analysis'||String(source.body||'').length>=1200));
 const useAi=!!analyzeImpl||hasFullTacticalText;
 const tacticalAnalysis=useAi?await (analyzeImpl||configuredAnalyzer(env))(match,sourceLookup,{env,fetchImpl}):null;
 const resultProvider=useAi?(analyzeImpl?'custom':String(env.AI_PROVIDER||'cloudflare').trim().toLowerCase()):'deterministic';
 const resultModel=useAi?configuredModel(env):'KOROVA TACTICS ENGINE';
 const rendered=renderTacticalArticle(match,{sourceLookup,tacticalAnalysis});
 const guardReport=verifyMatchArticle({match,html:rendered.content,profile:rendered.articleType==='quick-report'?'quick-brief':'full'});
 const guardEnabled=String(env.KOROVA_MATCH_GUARD||'on').trim().toLowerCase()!=='off';
 const guardStrict=String(env.KOROVA_MATCH_GUARD_STRICT||'').trim().toLowerCase()==='1'||/^true$/i.test(String(env.KOROVA_MATCH_GUARD_STRICT||''));
 if(guardEnabled){const blocking=(guardReport.checks||[]).filter(c=>!c.pass&&(c.severity==='fail'||(guardStrict&&c.severity==='warn')));if(blocking.length){const summary=blocking.map(c=>`- **${c.id}:** ${c.detail}`).join('\n');if(summaryPath)await fs.writeFile(summaryPath,JSON.stringify({ok:false,published:false,reason:'GUARD_FAILED',matchId:String(matchId),failed:blocking.map(c=>c.id),summary:blocking.map(c=>`${c.id}: ${c.detail}`)},null,2));return {ok:false,published:false,reason:'GUARD_FAILED',matchId:String(matchId),failed:blocking.map(c=>c.id),checks:guardReport.checks};}}
 const posts=batchState?.posts??await listTacticalPosts(bId,token,fetchImpl);const existing=postIdFromContent(posts,matchId);
 if(existing&&!updateExisting)return {ok:true,updated:false,published:false,alreadyPublished:true,id:existing.id,url:existing.url,title:existing.title,matchId:String(matchId)};
 if(!existing&&!createIfMissing)throw fail('TACTICAL_POST_NOT_FOUND',`No live تحليل-تكتيكي post found for match ${matchId}.`);
 const isTactical=rendered.articleType==='tactical';
 if(env.KOROVA_TACTICAL_REVIEW_REQUIRED==='1' && (isTactical || existing?.labels?.includes('تحليل-تكتيكي') || (existing && /KOROVA_TACTICAL_REVIEWED:v2\.1/.test(existing.content||'')))){
  return {ok:true,published:false,updated:false,reason:'REVIEWED_TACTICAL_PATH_ONLY',matchId:String(matchId),articleType:rendered.articleType};
 }
 const articleLabel=isTactical?'تحليل-تكتيكي':'تقرير-مباراة';const dropLabels=new Set(['تحليل-تكتيكي','تقرير-مباراة','أسرار-التكتيك','أسرار التكتيك']);const labels=[...new Set([...(existing?.labels||[]).filter(label=>!dropLabels.has(label)),articleLabel])];const base=`${API}/blogs/${encodeURIComponent(bId)}/posts`;
 let url,method,body;if(existing){url=`${base}/${encodeURIComponent(existing.id)}?publish=true`;method='PUT';body={kind:'blogger#post',id:existing.id,title:rendered.title,content:rendered.content,labels};}else{url=`${base}/?isDraft=false`;method='POST';body={kind:'blogger#post',title:rendered.title,content:rendered.content,labels};}
 const pr=await postWithRetry(url,{method,headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify(body)},fetchImpl,'BLOGGER_PUBLISH_FAILED',6,onRateLimit);const result=await jsonResponse(pr,'BLOGGER_PUBLISH_FAILED');if(!result.id||!result.url)throw fail('BLOGGER_CONFIRMATION_MISSING','Blogger did not confirm a post id and URL.');
 const outcome={ok:true,updated:!!existing,published:!existing,alreadyPublished:false,id:result.id,url:result.url,title:result.title||rendered.title,matchId:String(matchId),labels,articleType:rendered.articleType,editorialScores:rendered.scores,provider:resultProvider,model:resultModel,matchSources:{status:sourceLookup.status,count:sourceLookup.results?.length||0,sourceTypes:(sourceLookup.results||[]).map(s=>({publisher:s.publisher,type:s.type,chars:String(s.body||'').length,content:!!s.contentAvailable,matchBasis:s.matchBasis})),queries:sourceLookup.queries||0,errors:sourceLookup.errors||0,diagnostics:sourceLookup.diagnostics||null,strategy:sourceLookup.strategy||''}};
 if(summaryPath)await fs.writeFile(summaryPath,JSON.stringify(outcome,null,2));return outcome;
}

function dateInTimezone(date, timeZone='Africa/Lagos'){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 const value=Object.fromEntries(parts.filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
 return `${value.year}-${value.month}-${value.day}`;
}
function shiftIsoDate(date,days){const d=new Date(`${date}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
function isCompletedMatch(match){
 const status=String(match?.status||'').toLowerCase(),text=`${match?.status_text||''} ${match?.status_ar||''}`.toLowerCase();
 const complete=status==='finished'||/\bfull time\b|\bft\b|انتهت/.test(text);
 const hasScore=[match?.home_score,match?.away_score].every(x=>x!==null&&x!==undefined&&String(x).trim()!==''&&Number.isFinite(Number(x)));
 return complete&&hasScore&&String(match?.id??match?.event_key??'').trim()!=='';
}
export async function autoPublishFinishedMatches({env=process.env,fetchImpl=fetch,workerUrl,blogId,now=new Date(),limit=8,findSourcesImpl=findMatchSpecificSources,analyzeImpl}={}){
 const worker=(workerUrl||env.KOROVA_WORKER_URL||'https://korovasa.hakimziour762.workers.dev').replace(/\/$/,'');
 const majorOnly=String(env.KOROVA_MAJOR_ONLY??'1').trim()!=='0';
 const today=dateInTimezone(now),dates=[shiftIsoDate(today,-1),today],byId=new Map();
 for(const date of dates){
  const payload=await readMatchWorker(`${worker}/?date=${encodeURIComponent(date)}`,fetchImpl,'MATCH_LIST_FETCH_FAILED');
  if(!Array.isArray(payload.matches))throw fail('MATCH_LIST_INVALID',`Worker did not return a matches array for ${date}.`);
  for(const match of payload.matches)if(isCompletedMatch(match)){const id=String(match.id??match.event_key);if(!byId.has(id))byId.set(id,{...match,id});}
 }
 const completed=[...byId.values()];
 const allMatches=(majorOnly?completed.filter(isMajorCompetition):completed).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))||String(a.time||'').localeCompare(String(b.time||''))||String(a.id).localeCompare(String(b.id)));
 const bId=blogId||env.BLOGGER_BLOG_ID||DEFAULT_BLOG_ID,token=await getAccessToken(env,fetchImpl),posts=await listTacticalPosts(bId,token,fetchImpl);
 const pending=allMatches.filter(match=>!isUpToDatePost(postIdFromContent(posts,String(match.id))))
  .sort((a,b)=>Number(Boolean(postIdFromContent(posts,String(b.id))))-Number(Boolean(postIdFromContent(posts,String(a.id)))));
 const batchLimit=Math.min(20,Math.max(1,Math.trunc(Number(limit))||8));
 const matches=pending.slice(0,batchLimit),results=[];let stopped=null;
 const gapMs=Math.max(0,Number(env.KOROVA_PUBLISH_GAP_MS??1500));
 const onRateLimit=info=>console.error(`⏳ Blogger rate limit (${info.status}) — backoff ${info.waitMs}ms, attempt ${info.attempt}`);
 for(let i=0;i<matches.length;i++){const match=matches[i];
  const id=String(match.id),existing=postIdFromContent(posts,id);
  try{
   const outcome=await publishTacticalMatch({matchId:id,env,fetchImpl,workerUrl:worker,blogId:bId,createIfMissing:true,updateExisting:true,requireRichData:majorOnly&&!existing,findSourcesImpl,analyzeImpl,onRateLimit,batchState:{token,posts}});
   results.push(outcome);
   if(outcome.published&&!existing)posts.push({id:outcome.id,url:outcome.url,labels:outcome.labels,content:`<!-- KOROVA_TACTICS_ENGINE:v1 --><!-- korova-match:${id} --><!-- KOROVA_QUICK_REPORT:rich-v2 -->`});
   else if(outcome.updated&&existing)existing.content=`<!-- KOROVA_TACTICS_ENGINE:v1 --><!-- korova-match:${id} --><!-- KOROVA_QUICK_REPORT:rich-v2 -->`;
  }catch(error){results.push({ok:false,matchId:id,error:error.message,code:error.code||'ERROR'});
   if(error.code==='BLOGGER_PUBLISH_FAILED'&&[401,403,429].includes(error.status)){stopped=`blogger_http_${error.status}`;break;}
  }
  if(i<matches.length-1&&gapMs>0)await sleep(gapMs);
 }
 return{ok:results.every(result=>result.ok!==false),dates,scanned:byId.size,eligible:allMatches.length,filteredOut:byId.size-allMatches.length,attempted:results.length,skipped:allMatches.length-pending.length,backlog:Math.max(0,pending.length-results.length),batchLimit,stopped,results};
}

export async function upgradeExistingTacticalPosts({env=process.env,fetchImpl=fetch,workerUrl,blogId,limit=12,recheck=false,findSourcesImpl=findMatchSpecificSources,analyzeImpl}={}){
 const bId=blogId||env.BLOGGER_BLOG_ID||DEFAULT_BLOG_ID;
 const token=await getAccessToken(env,fetchImpl);
 const posts=await listTacticalPosts(bId,token,fetchImpl);
 const todo=[];
 for(const p of posts){
  const c=String(p.content||'');
  const quick=Array.isArray(p.labels)&&p.labels.includes('تقرير-مباراة');
  if(isUpToDatePost(p)&&!(recheck&&quick))continue;
  const m=c.match(/(?:korova-match:|KOROVA_TACTICS_MATCH_ID:)([A-Za-z0-9_-]+)/);
  if(m&&!todo.includes(m[1]))todo.push(m[1]);
 }
 const results=[];let stopped=null;
 const gapMs=Math.max(0,Number(env.KOROVA_PUBLISH_GAP_MS??1500));
 const onRateLimit=info=>console.error(`⏳ Blogger rate limit (${info.status}) — backoff ${info.waitMs}ms, attempt ${info.attempt}`);
 const slice=todo.slice(0,Math.max(1,limit));
 for(let i=0;i<slice.length;i++){
  const id=slice[i];
  try{
   results.push(await publishTacticalMatch({matchId:id,env,fetchImpl,workerUrl,blogId:bId,createIfMissing:false,updateExisting:true,findSourcesImpl,analyzeImpl,onRateLimit,batchState:{token,posts}}));
  }catch(error){
   if(error.code==='MATCH_FETCH_FAILED'){
    results.push({ok:true,skipped:true,updated:false,reason:'DETAILS_UNAVAILABLE',matchId:id,error:error.message});
   }else{
    results.push({ok:false,matchId:id,error:error.message,code:error.code||'ERROR'});
    if(error.code==='BLOGGER_PUBLISH_FAILED'&&[401,403,429].includes(error.status)){stopped=`blogger_http_${error.status}`;break;}
   }
  }
  if(i<slice.length-1&&gapMs>0)await sleep(gapMs);
 }
 return{ok:results.every(x=>x.ok),scanned:posts.length,eligible:todo.length,attempted:results.length,backlog:Math.max(0,todo.length-results.length),stopped,results};
}
export async function fixTacticalSectionLabels({env=process.env,fetchImpl=fetch,blogId}={}){const bId=blogId||env.BLOGGER_BLOG_ID||DEFAULT_BLOG_ID;const token=await getAccessToken(env,fetchImpl);const posts=new Map();for(const label of ['أسرار-التكتيك','أسرار التكتيك','تحليل-تكتيكي','تقرير-مباراة']){let pageToken='';for(let page=0;page<20;page++){const u=new URL(`${API}/blogs/${encodeURIComponent(bId)}/posts`);u.searchParams.set('status','LIVE');u.searchParams.set('labels',label);u.searchParams.set('maxResults','100');u.searchParams.set('fetchBodies','true');if(pageToken)u.searchParams.set('pageToken',pageToken);const r=await fetchImpl(u,{headers:{authorization:`Bearer ${token}`}});const d=await jsonResponse(r,'BLOGGER_LIST_FAILED');for(const p of d.items||[])posts.set(String(p.id),p);pageToken=d.nextPageToken||'';if(!pageToken)break;}}const results=[];for(const p of posts.values()){const labels=Array.isArray(p.labels)?[...p.labels]:[];const isMatch=/قراءة تكتيكية للمباراة|تقرير سريع|تقرير المباراة/.test(String(p.title||''))||labels.includes('تقرير-مباراة')||labels.includes('تحليل-تكتيكي');let next=null;if(isMatch&&(labels.includes('أسرار-التكتيك')||labels.includes('أسرار التكتيك')))next=labels.filter(l=>l!=='أسرار-التكتيك'&&l!=='أسرار التكتيك');if(!next||next.join('|')===labels.join('|'))continue;const r=await fetchImpl(`${API}/blogs/${encodeURIComponent(bId)}/posts/${encodeURIComponent(p.id)}`,{method:'PATCH',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({kind:'blogger#post',id:String(p.id),labels:next})});await jsonResponse(r,'BLOGGER_LABELS_PATCH_FAILED');results.push({ok:true,id:p.id,title:p.title,kind:'match-auto',before:labels,after:next});}return{ok:true,scanned:posts.size,fixed:results.length,results};}
function arg(name){const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:undefined;}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const run=process.argv.includes('--fix-section-labels')?fixTacticalSectionLabels({}):process.argv.includes('--auto-finished')?autoPublishFinishedMatches({limit:Number(arg('--limit')||8)}):process.argv.includes('--upgrade-existing')?upgradeExistingTacticalPosts({limit:Number(arg('--limit')||10),recheck:process.argv.includes('--recheck')}):publishTacticalMatch({matchId:arg('--match-id'),updateExisting:process.argv.includes('--no-update')?false:true,createIfMissing:!process.argv.includes('--update-only')});run.then(r=>{console.log(JSON.stringify(r,null,2));if(r.ok===false)process.exitCode=1;}).catch(e=>{console.error(`KOROVA TACTICS FAILED [${e.code||'ERROR'}]: ${e.message}`);process.exitCode=1;});}
