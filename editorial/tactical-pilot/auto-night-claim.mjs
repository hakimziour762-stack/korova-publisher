// Atomic, durable claim shared by both schedules and manual live dispatch.
// Keep it even after cancellation or an unconfirmed Blogger response: never resend.
function fail(code){throw Object.assign(new Error(code),{code});}
export async function claimTacticalDay(day,{env=process.env,fetchImpl=fetch}={}){
 const {KOROVA_TACTICAL_GITHUB_TOKEN:token,GITHUB_REPOSITORY:repo,GITHUB_SHA:sha}=env;
 if(!token||!/^[\w.-]+\/[\w.-]+$/.test(String(repo))||!/^[a-f0-9]{40}$/.test(String(sha))||!/^\d{4}-\d{2}-\d{2}$/.test(String(day)))fail('TACTICAL_DAY_LOCK_CONFIG_MISSING');
 const base=`https://api.github.com/repos/${repo}/git`;
 const relative=`tags/korova-tactical-attempt/${day}`,ref=`refs/${relative}`;
 const headers={authorization:`Bearer ${token}`,accept:'application/vnd.github+json','content-type':'application/json','x-github-api-version':'2022-11-28'};
 const call=async(url,options)=>{
  try{return await fetchImpl(url,{...options,headers,redirect:'error',signal:AbortSignal.timeout(10000)});}catch{fail('TACTICAL_DAY_LOCK_NETWORK_UNCONFIRMED');}
 };
 const created=await call(`${base}/refs`,{method:'POST',body:JSON.stringify({ref,sha})});
 if(created.status===201){const body=await created.json().catch(()=>null);if(body?.ref!==ref||body?.object?.sha!==sha)fail('TACTICAL_DAY_LOCK_CREATE_UNCONFIRMED');return true;}
 if(created.status===422||created.status===409){
  const existing=await call(`${base}/ref/${relative}`,{method:'GET'});
  if(existing.status===200){const body=await existing.json().catch(()=>null);if(body?.ref===ref)return false;}
  fail('TACTICAL_DAY_LOCK_COLLISION_UNCONFIRMED');
 }
 fail(`TACTICAL_DAY_LOCK_HTTP_${created.status}`);
}
