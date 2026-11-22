/* Match-specific source discovery via Tavily Search API. Only allowlisted publication/governing-body domains are cited. */
const SOURCES = [
  { name:'FIFA', type:'official', hosts:['fifa.com'] },
  { name:'FIFA Training Centre', type:'official', hosts:['fifatrainingcentre.com'] },
  { name:'UEFA', type:'official', hosts:['uefa.com'] },
  { name:'CAF', type:'official', hosts:['cafonline.com'] },
  { name:'CONMEBOL', type:'official', hosts:['conmebol.com'] },
  { name:'AFC', type:'official', hosts:['the-afc.com'] },
  { name:'IFAB', type:'official', hosts:['theifab.com'] },
  { name:'FAF', type:'official', hosts:['faf.dz'] },
  { name:'LFP Algérie', type:'official', hosts:['lfp.dz'] },
  { name:'Premier League', type:'official', hosts:['premierleague.com'] },
  { name:'LaLiga', type:'official', hosts:['laliga.com'] },
  { name:'Serie A', type:'official', hosts:['legaseriea.it'] },
  { name:'Bundesliga', type:'official', hosts:['bundesliga.com'] },
  { name:'Ligue 1', type:'official', hosts:['ligue1.com'] },
  { name:'The FA', type:'official', hosts:['thefa.com'] },
  { name:'RFEF', type:'official', hosts:['rfef.es'] },
  { name:'FFF', type:'official', hosts:['fff.fr'] },
  { name:'FIGC', type:'official', hosts:['figc.it'] },
  { name:'DFB', type:'official', hosts:['dfb.de'] },
  { name:'The Analyst / Opta', type:'analysis', hosts:['theanalyst.com'] },
  { name:'StatsBomb', type:'analysis', hosts:['statsbomb.com'] },
  { name:'The Athletic', type:'analysis', hosts:['theathletic.com','nytimes.com'] },
  { name:'Coaches’ Voice', type:'analysis', hosts:['coachesvoice.com'] },
  { name:'Spielverlagerung', type:'analysis', hosts:['spielverlagerung.com'] },
  { name:'Total Football Analysis', type:'analysis', hosts:['totalfootballanalysis.com'] },
  { name:'Tactical Times', type:'analysis', hosts:['tacticaltimes.com'] },
  { name:'CIES Football Observatory', type:'analysis', hosts:['football-observatory.com'] },
  { name:'FBref', type:'data', hosts:['fbref.com'] },
  { name:'Understat', type:'data', hosts:['understat.com'] },
  { name:'WhoScored', type:'data', hosts:['whoscored.com'] },
  { name:'Sofascore', type:'data', hosts:['sofascore.com'] },
  { name:'FotMob', type:'data', hosts:['fotmob.com'] },
  { name:'BBC Sport', type:'media', hosts:['bbc.com','bbc.co.uk'] },
  { name:'Sky Sports', type:'media', hosts:['skysports.com'] },
  { name:'L’Équipe', type:'media', hosts:['lequipe.fr'] },
  { name:'Marca', type:'media', hosts:['marca.com'] },
  { name:'AS', type:'media', hosts:['as.com'] },
  { name:'Gazzetta dello Sport', type:'media', hosts:['gazzetta.it'] },
  { name:'kicker', type:'media', hosts:['kicker.de'] },
  { name:'The Guardian', type:'media', hosts:['theguardian.com'] },
  { name:'RFI', type:'media', hosts:['rfi.fr'] },
  { name:'APS', type:'media', hosts:['aps.dz'] }
];
const ALIASES = new Map([
  ['ليفربول',['Liverpool','Liverpool FC']],['مانشستر يونايتد',['Manchester United','Man United','Man Utd']],['مانشستر سيتي',['Manchester City','Man City']],['أرسنال',['Arsenal']],['تشيلسي',['Chelsea']],['توتنهام هوتسبير',['Tottenham','Tottenham Hotspur']],['نيوكاسل يونايتد',['Newcastle United']],
  ['ريال مدريد',['Real Madrid']],['برشلونة',['Barcelona','FC Barcelona']],['أتلتيكو مدريد',['Atletico Madrid','Atlético Madrid']],['بايرن ميونخ',['Bayern Munich','Bayern München']],['بوروسيا دورتموند',['Borussia Dortmund']],['يوفنتوس',['Juventus']],['إنتر ميلان',['Inter Milan','Inter']],['ميلان',['AC Milan','Milan']],['نابولي',['Napoli']],['باريس سان جيرمان',['Paris Saint-Germain','PSG']],['مارسيليا',['Marseille']],['ليون',['Lyon']],['أياكس',['Ajax']],['بنفيكا',['Benfica']],['بورتو',['Porto']],
  ['الأهلي',['Al Ahly','Al-Ahly']],['الزمالك',['Zamalek']],['الوداد الرياضي',['Wydad','Wydad Casablanca']],['الرجاء الرياضي',['Raja Casablanca','Raja']],['اتحاد العاصمة',['USM Alger']],['شبيبة القبائل',['JS Kabylie']],['مولودية الجزائر',['MC Alger']],['شباب بلوزداد',['CR Belouizdad']]
]);
const clean = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function domainInfo(raw) {
  try { const host=new URL(raw).hostname.toLowerCase().replace(/^www\./,''); return SOURCES.find(s=>s.hosts.some(h=>host===h||host.endsWith('.'+h))) ? {host,source:SOURCES.find(s=>s.hosts.some(h=>host===h||host.endsWith('.'+h)))} : null; } catch { return null; }
}
function aliasesFor(match,side) {
  const team=String(match?.[side]??'').trim();
  const candidates=[team,match?.[`${side}_en`],match?.[`${side}_name_en`],match?.[`${side}_team_name_en`],...(ALIASES.get(team)||[])].filter(Boolean).map(String);
  return [...new Set(candidates.map(clean).filter(Boolean))];
}
function mentions(text,aliases){const t=clean(text);return aliases.some(a=>a&&t.includes(a));}
function exactMatchBasis(item,match,text){
  const t=clean(text);const date=String(match?.date??'').slice(0,10);let dateHit=false;
  if(date){const parts=date.split('-');dateHit=t.includes(clean(date))||t.includes(clean(parts.join(' ')));if(parts.length===3){const [y,mo,d]=parts.map(Number);const dt=new Date(Date.UTC(y,mo-1,d));const fullEn=clean(new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(dt));const shortEn=clean(new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(dt));const dayMonth=clean(new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',timeZone:'UTC'}).format(dt));dateHit=dateHit||t.includes(fullEn)||t.includes(shortEn)||t.includes(dayMonth);}}
  const hs=Number(match?.home_score??match?.homeScore),as=Number(match?.away_score??match?.awayScore);let scoreHit=false;
  if(Number.isFinite(hs)&&Number.isFinite(as)){const scorePattern=new RegExp(`(?:^|\\D)${hs}\\s*[-–—:：]\\s*${as}(?:$|\\D)`);const reversed=new RegExp(`(?:^|\\D)${as}\\s*[-–—:：]\\s*${hs}(?:$|\\D)`);scoreHit=scorePattern.test(String(text))||reversed.test(String(text));}
  if(dateHit)return 'date';if(scoreHit)return 'score';
  const age=item?.published_date??item?.page_age??item?.age;if(age){const published=new Date(age);const matchDay=new Date(`${date}T00:00:00Z`);if(Number.isFinite(published.getTime())&&Number.isFinite(matchDay.getTime())){const diff=(published-matchDay)/86400000;if(diff>=-1&&diff<=5)return 'publication-date';}}
  return '';
}
function escSnippet(value){return String(value??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,700);}
async function request(query,{apiKey,fetchImpl,country,searchLang}){
  const headers={'Content-Type':'application/json',Accept:'application/json'};
  if(apiKey)headers.Authorization=`Bearer ${apiKey}`;
  const res=await fetchImpl('https://api.tavily.com/search',{method:'POST',headers,body:JSON.stringify({query,search_depth:'basic',topic:'general',max_results:20,include_answer:false,include_raw_content:false,include_domains:SOURCES.flatMap(s=>s.hosts)}),signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw new Error(`Tavily Search HTTP ${res.status}`);
  const data=await res.json();return Array.isArray(data?.results)?data.results:[];
}
export function buildMatchQueries(match){
  const home=String(match?.home??'').trim(),away=String(match?.away??'').trim();
  const league=String(match?.league_name??match?.league??'').replace(/[^\p{L}\p{N}\s-]/gu,' ').trim();
  const date=String(match?.date??'').slice(0,10);
  const score=match?.home_score!=null&&match?.away_score!=null?`${match.home_score}-${match.away_score}`:'';
  const red=Array.isArray(match?.cards)&&match.cards.some(c=>/red|حمر|ريد\s*كارد/i.test(String(c?.card??c?.type??'')));
  const eventHint=red?'بطاقة حمراء طرد':'تقرير المباراة';
  const q1=[home,away,league,date,score,eventHint,'تحليل تكتيكي'].filter(Boolean).join(' ');
  const hEn=aliasesFor(match,'home').find(x=>/[a-z]/i.test(x))||'',aEn=aliasesFor(match,'away').find(x=>/[a-z]/i.test(x))||'';
  const q2=hEn&&aEn?[hEn,aEn,league,date,score,red?'red card sent off':'football match report tactical analysis'].filter(Boolean).join(' '):'';
  return [...new Set([q1,q2].filter(Boolean))];
}
export async function findMatchSpecificSources(match,{apiKey=process.env.TAVILY_API_KEY,fetchImpl=fetch,maxResults=5}={}){
  if(!match||typeof match!=='object')return {status:'invalid_match',provider:'Tavily Search',results:[]};
  if(!apiKey)return {status:'missing_key',provider:'Tavily Search',results:[]};
  const queries=buildMatchQueries(match);if(!queries.length)return {status:'no_query',provider:'Tavily Search',results:[]};
  const batches=await Promise.allSettled(queries.map((q,i)=>request(q,{apiKey,fetchImpl,country:i===0?'DZ':'GB',searchLang:i===0?'ar':'en'})));
  const homeAliases=aliasesFor(match,'home'),awayAliases=aliasesFor(match,'away');
  const results=[],seen=new Set();let requestErrors=0;
  for(const batch of batches){if(batch.status!=='fulfilled'){requestErrors++;continue;}for(const item of batch.value){
    const info=domainInfo(item.url);if(!info)continue;
    const title=escSnippet(item.title),description=escSnippet(item.description||item.content||'');
    const evidenceText=`${title} ${description}`;
    // Require both participants to be named; avoid attaching a generic club page or an unrelated fixture.
    if(!mentions(evidenceText,homeAliases)||!mentions(evidenceText,awayAliases))continue;
    const basis=exactMatchBasis(item,match,evidenceText);if(!basis)continue;
    const url=String(item.url||'');if(!/^https:\/\//i.test(url)||seen.has(url))continue;seen.add(url);
    results.push({title:title||info.source.name,url,publisher:info.source.name,domain:info.host,type:info.source.type,date:escSnippet(item.page_age||item.age||''),snippet:description,matchBasis:basis,provider:'Tavily Search'});
  }}
  const rank={official:0,analysis:1,data:2,media:3};
  results.sort((a,b)=>(rank[a.type]-rank[b.type])||a.publisher.localeCompare(b.publisher));
  return {status:results.length?'ok':requestErrors?'search_failed':'no_match_sources',provider:'Tavily Search',queries:queries.length,results:results.slice(0,Math.max(1,Math.min(10,maxResults))),errors:requestErrors};
}
export { SOURCES as TRUSTED_MATCH_SOURCES, domainInfo };
