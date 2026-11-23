import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { renderTacticalArticle } from './korova-tactics-render.mjs';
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
async function listTacticalPosts(blogId,token,fetchImpl){let pageToken='',all=[];for(let page=0;page<20;page++){const u=new URL(`${API}/blogs/${encodeURIComponent(blogId)}/posts`);u.searchParams.set('status','LIVE');u.searchParams.set('labels','تحليل-تكتيكي');u.searchParams.set('maxResults','100');u.searchParams.set('fetchBodies','true');if(pageToken)u.searchParams.set('pageToken',pageToken);const r=await fetchImpl(u,{headers:{authorization:`Bearer ${token}`}});const d=await jsonResponse(r,'BLOGGER_LIST_FAILED');all.push(...(d.items||[]));pageToken=d.nextPageToken||'';if(!pageToken)break;}return all;}
function postIdFromContent(posts,id){const escaped=String(id).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const re=new RegExp(`(?:korova-match:${escaped}\\s*-->|KOROVA_TACTICS_MATCH_ID:${escaped};)`);return posts.find(p=>re.test(p.content||''))||null;}
export async function publishTacticalMatch({matchId,env=process.env,fetchImpl=fetch,workerUrl,blogId,createIfMissing=true,updateExisting=true,summaryPath,findSourcesImpl=findMatchSpecificSources,analyzeImpl}={}){
 if(!matchId)throw fail('MATCH_ID_REQUIRED','Provide a real matchId.');
 const worker=(workerUrl||env.KOROVA_WORKER_URL||'https://korovasa.hakimziour762.workers.dev').replace(/\/$/,'');
 const detailsUrl=`${worker}/?type=details&matchId=${encodeURIComponent(matchId)}`;
 const dr=await fetchImpl(detailsUrl);const payload=await jsonResponse(dr,'MATCH_FETCH_FAILED');const match=payload.match||payload.data?.match||payload;
 if(String(match.id??match.matchId??match.event_key??'')!==String(matchId))throw fail('MATCH_ID_MISMATCH','Worker returned a different or unlabelled match id.');
 // Check Blogger credentials before paying for a model completion; no Blogger write happens until all analysis succeeds.
 const bId=blogId||env.BLOGGER_BLOG_ID||DEFAULT_BLOG_ID;const token=await getAccessToken(env,fetchImpl);
 let sourceLookup;try{sourceLookup=await findSourcesImpl(match,{apiKey:env.TAVILY_API_KEY,fetchImpl});}catch(error){sourceLookup={status:'search_failed',provider:'Tavily Search',results:[],error:String(error.message||error).slice(0,180)};}
 const hasFullTacticalText=(sourceLookup.results||[]).some(source=>source.type==='analysis'&&source.contentAvailable===true);
 const useAi=!!analyzeImpl||hasFullTacticalText;
 const tacticalAnalysis=useAi?await (analyzeImpl||configuredAnalyzer(env))(match,sourceLookup,{env,fetchImpl}):null;
 const resultProvider=useAi?(analyzeImpl?'custom':String(env.AI_PROVIDER||'cloudflare').trim().toLowerCase()):'deterministic';
 const resultModel=useAi?configuredModel(env):'KOROVA TACTICS ENGINE';
 const rendered=renderTacticalArticle(match,{sourceLookup,tacticalAnalysis});
 const posts=await listTacticalPosts(bId,token,fetchImpl);const existing=postIdFromContent(posts,matchId);
 if(existing&&!updateExisting)return {ok:true,updated:false,published:false,alreadyPublished:true,id:existing.id,url:existing.url,title:existing.title,matchId:String(matchId)};
 if(!existing&&!createIfMissing)throw fail('TACTICAL_POST_NOT_FOUND',`No live تحليل-تكتيكي post found for match ${matchId}.`);
 const labels=[...new Set([...(existing?.labels||[]),'تحليل-تكتيكي'])];const base=`${API}/blogs/${encodeURIComponent(bId)}/posts`;
 let url,method,body;if(existing){url=`${base}/${encodeURIComponent(existing.id)}?publish=true`;method='PUT';body={kind:'blogger#post',id:existing.id,title:rendered.title,content:rendered.content,labels};}else{url=`${base}/?isDraft=false`;method='POST';body={kind:'blogger#post',title:rendered.title,content:rendered.content,labels};}
 const pr=await fetchImpl(url,{method,headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify(body)});const result=await jsonResponse(pr,'BLOGGER_PUBLISH_FAILED');if(!result.id||!result.url)throw fail('BLOGGER_CONFIRMATION_MISSING','Blogger did not confirm a post id and URL.');
 const outcome={ok:true,updated:!!existing,published:!existing,alreadyPublished:false,id:result.id,url:result.url,title:result.title||rendered.title,matchId:String(matchId),labels,provider:resultProvider,model:resultModel,matchSources:{status:sourceLookup.status,count:sourceLookup.results?.length||0,queries:sourceLookup.queries||0,errors:sourceLookup.errors||0,diagnostics:sourceLookup.diagnostics||null,strategy:sourceLookup.strategy||''}};
 if(summaryPath)await fs.writeFile(summaryPath,JSON.stringify(outcome,null,2));return outcome;
}
export async function upgradeExistingTacticalPosts({env=process.env,fetchImpl=fetch,workerUrl,blogId,limit=10,findSourcesImpl=findMatchSpecificSources,analyzeImpl}={}){const bId=blogId||env.BLOGGER_BLOG_ID||DEFAULT_BLOG_ID;const token=await getAccessToken(env,fetchImpl);const posts=await listTacticalPosts(bId,token,fetchImpl);const todo=[];for(const p of posts){const c=String(p.content||'');if(/KOROVA_TACTICS_ENGINE:v1/.test(c))continue;const m=c.match(/(?:korova-match:|KOROVA_TACTICS_MATCH_ID:)([A-Za-z0-9_-]+)/);if(m&&!todo.includes(m[1]))todo.push(m[1]);}const results=[];for(const id of todo.slice(0,Math.max(1,limit))){try{results.push(await publishTacticalMatch({matchId:id,env,fetchImpl,workerUrl,blogId:bId,createIfMissing:false,updateExisting:true,findSourcesImpl,analyzeImpl}));}catch(error){results.push({ok:false,matchId:id,error:error.message,code:error.code||'ERROR'});}}return{ok:results.every(x=>x.ok),scanned:posts.length,eligible:todo.length,attempted:results.length,results};}
function arg(name){const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:undefined;}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const run=process.argv.includes('--upgrade-existing')?upgradeExistingTacticalPosts({limit:Number(arg('--limit')||10)}):publishTacticalMatch({matchId:arg('--match-id'),updateExisting:process.argv.includes('--no-update')?false:true,createIfMissing:!process.argv.includes('--update-only')});run.then(r=>{console.log(JSON.stringify(r,null,2));if(r.ok===false)process.exitCode=1;}).catch(e=>{console.error(`KOROVA TACTICS FAILED [${e.code||'ERROR'}]: ${e.message}`);process.exitCode=1;});}
