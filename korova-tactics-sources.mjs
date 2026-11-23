/* Match-specific source discovery via Tavily Search API.
   Existing trusted publishers stay in place; official club domains are additive. */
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
  { name:'Manchester United', type:'official', hosts:['manutd.com'] },
  { name:'Liverpool FC', type:'official', hosts:['liverpoolfc.com'] },
  { name:'Arsenal', type:'official', hosts:['arsenal.com'] },
  { name:'Chelsea FC', type:'official', hosts:['chelseafc.com'] },
  { name:'Tottenham Hotspur', type:'official', hosts:['tottenhamhotspur.com'] },
  { name:'Newcastle United', type:'official', hosts:['newcastleunited.com'] },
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
  ['ليفربول',['Liverpool','Liverpool FC']],['مانشستر يونايتد',['Manchester United','Man United','Man Utd','United']],['مانشستر سيتي',['Manchester City','Man City']],['أرسنال',['Arsenal']],['تشيلسي',['Chelsea']],['توتنهام هوتسبير',['Tottenham','Tottenham Hotspur','Spurs']],['نيوكاسل يونايتد',['Newcastle United','Newcastle']],
  ['أستون فيلا',['Aston Villa','Villa']],['بورنموث',['Bournemouth']],['برينتفورد',['Brentford']],['برايتون',['Brighton','Brighton & Hove Albion']],['بيرنلي',['Burnley']],['كريستال بالاس',['Crystal Palace','Palace']],['إيفرتون',['Everton']],['فولهام',['Fulham']],['ليدز يونايتد',['Leeds United','Leeds']],['نوتنغهام فورست',['Nottingham Forest','Nottm Forest','Forest']],['سندرلاند',['Sunderland']],['وست هام يونايتد',['West Ham','West Ham United']],['وولفرهامبتون واندررز',['Wolves','Wolverhampton','Wolverhampton Wanderers']],['إيبسويتش تاون',['Ipswich Town','Ipswich']],
  ['ريال مدريد',['Real Madrid']],['برشلونة',['Barcelona','FC Barcelona']],['أتلتيكو مدريد',['Atletico Madrid','Atlético Madrid']],['أتلتيك بلباو',['Athletic Bilbao','Athletic Club','Athletic']],['ريال سوسيداد',['Real Sociedad','Sociedad']],['ريال بيتيس',['Real Betis','Betis']],['فياريال',['Villarreal']],['إشبيلية',['Sevilla']],['فالنسيا',['Valencia']],['خيتافي',['Getafe']],['أوساسونا',['Osasuna']],['رايو فايكانو',['Rayo Vallecano','Rayo']],['مايوركا',['Mallorca','Real Mallorca']],['سيلتا فيغو',['Celta Vigo','Celta']],['ألافيس',['Alaves','Deportivo Alaves']],['إسبانيول',['Espanyol','RCD Espanyol']],['ليغانيس',['Leganes']],['بلد الوليد',['Real Valladolid','Valladolid']],['إلتشي',['Elche']],['ريال أوفييدو',['Real Oviedo','Oviedo']],['لاس بالماس',['Las Palmas']],['جيرونا',['Girona']],
  ['بايرن ميونخ',['Bayern Munich','Bayern München','FC Bayern']],['بوروسيا دورتموند',['Borussia Dortmund','Dortmund','BVB']],['باير ليفركوزن',['Bayer Leverkusen','Leverkusen']],['لايبزيغ',['RB Leipzig','Leipzig']],['شتوتغارت',['Stuttgart']],['آينتراخت فرانكفورت',['Eintracht Frankfurt','Frankfurt']],['فرايبورغ',['Freiburg','SC Freiburg']],['هوفنهايم',['Hoffenheim']],['ماينتس',['Mainz','Mainz 05']],['أوغسبورغ',['Augsburg']],['يونيون برلين',['Union Berlin']],['فيردر بريمن',['Werder Bremen','Bremen']],['بوخوم',['Bochum']],['هايدنهايم',['Heidenheim']],['سانت باولي',['St. Pauli','St Pauli']],['كولون',['FC Koln','FC Köln','Köln','Koln','Cologne','FC Cologne']],['هامبورغ',['Hamburg','HSV']],['هولشتاين كيل',['Holstein Kiel','Kiel']],['بوروسيا مونشنغلادباخ',['Borussia Monchengladbach','Monchengladbach','Gladbach']],
  ['يوفنتوس',['Juventus']],['إنتر ميلان',['Inter Milan','Inter']],['ميلان',['AC Milan','Milan']],['نابولي',['Napoli']],['روما',['Roma','AS Roma']],['لاتسيو',['Lazio']],['أتالانتا',['Atalanta']],['فيورنتينا',['Fiorentina']],['بولونيا',['Bologna']],['تورينو',['Torino']],['أودينيزي',['Udinese']],['جنوى',['Genoa']],['كالياري',['Cagliari']],['هيلاس فيرونا',['Hellas Verona','Verona']],['إمبولي',['Empoli']],['ليتشي',['Lecce']],['مونزا',['Monza']],['بارما',['Parma']],['كومو',['Como']],['ساسولو',['Sassuolo']],['بيزا',['Pisa']],
  ['باريس سان جيرمان',['Paris Saint-Germain','PSG']],['مارسيليا',['Marseille','Olympique Marseille']],['ليون',['Lyon','Olympique Lyon']],['موناكو',['Monaco','AS Monaco']],['ليل',['Lille','LOSC']],['نيس',['Nice','OGC Nice']],['رين',['Rennes','Stade Rennais']],['لانس',['Lens','RC Lens']],['ستاد ريمس',['Reims','Stade de Reims']],['تولوز',['Toulouse']],['نانت',['Nantes']],['أنجيه',['Angers']],['أوكسير',['Auxerre']],['ستراسبورغ',['Strasbourg']],['لوهافر',['Le Havre']],['بريست',['Brest']],['سانت إتيان',['Saint-Etienne','Saint Etienne','ASSE']],['مونبلييه',['Montpellier']],['باريس إف سي',['Paris FC']],
  ['الترجي التونسي',['Esperance','Esperance de Tunis','Etoile de Tunis','ETT']],['النجم الساحلي',['Etoile Sahel','Etoile du Sahel']],['الملعب التونسي',['Stade Tunisien']],['النادي البنزرتي',['CA Bizertin','Bizertin','Club Atletique Bizertin']],['النادي الأفريقي',['Club Africain']],['الصفاقسي',['CS Sfaxien','Sfax']],['الملعب القابسي',['Stade Gabesien']],['اتحاد بن قردان',['US Ben Guerdane','Ben Guerdane']],['شبيبة القيروان',['JS Kairouan','Kairouan']],
  ['الأهلي',['Al Ahly','Al-Ahly']],['الزمالك',['Zamalek']],['بيراميدز',['Pyramids','Pyramids FC']],['الإسماعيلي',['Ismaily']],['المصري',['Al Masry','Masry']],
  ['الوداد الرياضي',['Wydad','Wydad Casablanca']],['الرجاء الرياضي',['Raja Casablanca','Raja']],['الجيش الملكي',['AS FAR','FAR Rabat']],['نهضة بركان',['RS Berkane','Berkane']],['اتحاد طنجة',['IR Tanger','Tanger']],['حسنية أكادير',['Hassania Agadir']],['الفتح الرباطي',['FUS Rabat']],
  ['اتحاد العاصمة',['USM Alger','USM Algeres']],['اتحاد الجزائر',['USM Alger']],['شبيبة القبائل',['JS Kabylie','Kabylie']],['مولودية الجزائر',['MC Alger','Mouloudia Alger']],['شباب بلوزداد',['CR Belouizdad','Belouizdad']],['مولودية وهران',['MC Oran','Oran']],['شباب قسنطينة',['CS Constantine','Constantine']],['نصر حسين داي',['NA Hussein Dey','Hussein Dey']],['بارادو',['Paradou AC','Paradou']],['جمعية الشلف',['ASO Chlef','Chlef']],
  ['الاتحاد',['Al Ittihad','Ittihad','Al-Ittihad']],['النصر',['Al Nassr','Nassr']],['الهلال',['Al Hilal','Hilal']],['الشباب',['Al Shabab','Shabab']],['أهلي جدة',['Al Ahli','Ahli Jeddah','Al-Ahli Saudi']],['السد',['Al Sadd','Sadd']],['الدحيل',['Al Duhail','Duhail']],
  ['أياكس',['Ajax']],['بنفيكا',['Benfica']],['بورتو',['Porto']],['سبورتينغ لشبونة',['Sporting CP','Sporting Lisbon']],['غلطة سراي',['Galatasaray']],['فنربخشة',['Fenerbahce','Fenerbahçe']],
  ['الجزائر',['Algeria','Algeria national team','Fennecs']],['تونس',['Tunisia','Carthage Eagles']],['المغرب',['Morocco']],['مصر',['Egypt']],['فرنسا',['France']],['إنجلترا',['England']],['إسبانيا',['Spain']],['ألمانيا',['Germany']],['إيطاليا',['Italy']],['البرتغال',['Portugal']],['هولندا',['Netherlands','Holland']],['البرازيل',['Brazil']],['الأرجنتين',['Argentina']],['السنغال',['Senegal']],['نيجيريا',['Nigeria']],['الكاميرون',['Cameroon']],['ساحل العاج',['Ivory Coast','Cote dIvoire','Côte dIvoire']],['غانا',['Ghana']],['مالي',['Mali']],['بوركينا فاسو',['Burkina Faso']],['جنوب إفريقيا',['South Africa']],['السعودية',['Saudi Arabia']],['قطر',['Qatar']]
]);
const clean = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function domainInfo(raw) {
  try { const host=new URL(raw).hostname.toLowerCase().replace(/^www\./,''); const source=SOURCES.find(s=>s.hosts.some(h=>host===h||host.endsWith('.'+h)));return source?{host,source}:null; } catch { return null; }
}
function aliasesFor(match,side) {
  const team=String(match?.[side]??'').trim();
  const candidates=[team,match?.[`${side}_en`],match?.[`${side}_name_en`],match?.[`${side}_team_name_en`],...(ALIASES.get(team)||[])].filter(Boolean).map(String);
  // Expand both Arabic->English and English->Arabic aliases so short provider labels
  // (e.g. Man Utd) still match the full club name used in a report.
  const normalized=new Set(candidates.map(clean));
  for(const [local,variants] of ALIASES){if(normalized.has(clean(local))||variants.some(v=>normalized.has(clean(v))))candidates.push(local,...variants);}
  return [...new Set(candidates.map(clean).filter(Boolean))];
}
function mentions(text,aliases){
  const tokens=clean(text).split(' ').filter(Boolean);
  return aliases.some(alias=>{const phrase=alias.split(' ').filter(Boolean);if(!phrase.length)return false;for(let i=0;i<=tokens.length-phrase.length;i++){const first=tokens[i]===phrase[0]||(phrase[0].startsWith('ال')&&tokens[i]===`و${phrase[0]}`);if(first&&phrase.slice(1).every((word,j)=>tokens[i+j+1]===word))return true;}return false;});
}
function exactMatchBasis(item,match,title){
  // Exact fixture date in headline/URL is strongest. Score is NEVER sufficient:
  // it caused an unrelated 2022 Liverpool–United 4-0 article to pass for a 2026 fixture.
  const rawIdentity=`${title} ${item?.url??''}`;const t=clean(rawIdentity);const date=String(match?.date??'').slice(0,10);let dateHit=false;
  if(date){const parts=date.split('-');dateHit=t.includes(clean(date))||t.includes(clean(parts.join(' ')));if(parts.length===3){const [y,mo,d]=parts.map(Number);const dt=new Date(Date.UTC(y,mo-1,d));const fullEn=clean(new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(dt));const shortEn=clean(new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(dt));const dayMonth=clean(new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',timeZone:'UTC'}).format(dt));dateHit=dateHit||t.includes(fullEn)||t.includes(shortEn)||t.includes(dayMonth);}}
  if(dateHit)return 'date';
  // Otherwise require a real publication timestamp close to the fixture AND a fixture/report-style title.
  const padded=` ${t} `;const headlineContext=[' match ',' report ',' fixture ',' highlights ',' recap ',' vs ',' v ',' game ',' live ',' liveblog ',' box score ',' statistics ',' tactical ',' analysis ',' breakdown ','مباراة','مواجهة','تقرير','تحليل','ملخص','مباشر','إحصاءات'].some(term=>padded.includes(term));
  const publishedRaw=item?.published_date??item?.publishedDate??'';const published=new Date(publishedRaw);const matchDay=new Date(`${date}T00:00:00Z`);
  if(headlineContext&&Number.isFinite(published.getTime())&&Number.isFinite(matchDay.getTime())){const diff=(published-matchDay)/86400000;if(diff>=-1&&diff<=3)return 'publication-date';}
  return '';
}
function canonicalUrl(raw){
  try{const u=new URL(raw);u.hash='';for(const key of [...u.searchParams.keys()])if(/^utm_/i.test(key)||['fbclid','gclid','ref','eafs_enabled'].includes(key.toLowerCase()))u.searchParams.delete(key);u.pathname=u.pathname.replace(/\/$/,'')||'/';return u.toString();}catch{return String(raw||'');}
}
function resultType(source,item,title,url,full){
  const t=clean(`${title} ${url}`);
  if(source.name==='The Guardian'){
    // A Guardian page is normally press coverage. Promote only a substantial,
    // match-specific report with multiple tactical signals in extracted text.
    const text=clean(full);
    const signals=[/press|pressing|pressure|pressed/.test(text),/formation|shape|back five|five man defence|five man defense/.test(text),/defen[cs]|backtracking|covering defender|centre back|center back/.test(text),/midfield|channel|space|wide|width|build up|transition|counter attack/.test(text),/tactic|tactical|overload|marking|line of/.test(text)];
    if(full.length>=800&&signals.filter(Boolean).length>=2)return 'analysis';
    return 'media';
  }
  if(source.name!=='The Athletic')return source.type;
  if(/box score|statistics|statistical|stats|scoreboard/.test(t))return 'data';
  if(/live blog|live updates|discussion|minute by minute/.test(t))return 'media';
  if(/tactic|tactical|analysis|breakdown|how |why |coach|formation/.test(t)||full.length>=1200)return 'analysis';
  return 'media';
}
function plainText(value){return String(value??'').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/\s+/g,' ').trim();}
function escSnippet(value){return plainText(value).slice(0,700);}
async function request(query,{apiKey,fetchImpl,domains}){
  const headers={'Content-Type':'application/json',Accept:'application/json'};
  if(apiKey)headers.Authorization=`Bearer ${apiKey}`;
  const payload={query,search_depth:'basic',topic:'general',max_results:20,include_answer:false,include_raw_content:true};
  if(domains?.length)payload.include_domains=domains;
  const res=await fetchImpl('https://api.tavily.com/search',{method:'POST',headers,body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)});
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
  const raw=[home,away,league,date,score,eventHint].filter(Boolean).join(' ');
  const hEn=aliasesFor(match,'home').find(x=>/[a-z]/i.test(x))||'',aEn=aliasesFor(match,'away').find(x=>/[a-z]/i.test(x))||'';
  const english=[hEn,aEn,league,date,score].filter(Boolean).join(' ');
  const matchTerms=english||raw;
  const queries=[
    `${matchTerms} ${date} ${score} Coaches Voice tactical analysis`,
    `${matchTerms} ${date} ${score} Guardian match report tactical analysis`,
    `${matchTerms} ${date} ${score} The Athletic tactical analysis match breakdown`,
    `${matchTerms} ${date} ${score} open tactical analysis match report`
  ];
  if(red)queries[0]=`${queries[0]} بطاقة حمراء طرد`;
  return [...new Set(queries.map(q=>q.replace(/\s+/g,' ').trim()).filter(Boolean))];
}
function domainsForQuery(index){
  if(index===0)return ['theguardian.com'];
  if(index===1)return ['coachesvoice.com'];
  if(index===2)return ['theathletic.com','nytimes.com'];
  return SOURCES.filter(s=>!['Coaches’ Voice','The Guardian','The Athletic'].includes(s.name)&&['analysis','official','data','media'].includes(s.type)).flatMap(s=>s.hosts);
}
function sourcePriority(result){
  if(result.publisher==='The Guardian'&&result.type==='analysis')return 0;
  if(result.publisher==='Coaches’ Voice')return 1;
  if(result.publisher==='The Athletic')return 2;
  if(result.type==='analysis')return 2;
  if(result.type==='official')return 3;
  if(result.type==='data')return 4;
  return 5;
}
function collectResults(items,match,diagnostics,seen,allowedPublisher=null){
  const homeAliases=aliasesFor(match,'home'),awayAliases=aliasesFor(match,'away'),results=[];
  for(const item of items){
    diagnostics.returned++;
    const info=domainInfo(item.url);if(!info||(allowedPublisher&&!allowedPublisher(info.source.name)))continue;diagnostics.trusted++;
    const title=escSnippet(item.title),description=escSnippet(item.description||item.content||'');
    const extracted=plainText(item.raw_content||'');
    const body=extracted||description;
    const identityText=`${title} ${item.url||''}`;
    if(!mentions(identityText,homeAliases)||!mentions(identityText,awayAliases))continue;diagnostics.teamsMatched++;
    const basis=exactMatchBasis(item,match,title);if(!basis)continue;diagnostics.matchMatched++;
    const url=String(item.url||''),canonical=canonicalUrl(url);if(!/^https:\/\//i.test(url)||seen.has(canonical))continue;seen.add(canonical);
    results.push({title:title||info.source.name,url,publisher:info.source.name,domain:info.host,type:resultType(info.source,item,title,url,extracted),date:escSnippet(item.published_date||item.page_age||item.age||''),snippet:description,body:body.slice(0,7000),contentAvailable:extracted.length>=800,matchBasis:basis,provider:'Tavily Search'});
  }
  return results;
}
export async function findMatchSpecificSources(match,{apiKey=process.env.TAVILY_API_KEY,fetchImpl=fetch,maxResults=5}={}){
  if(!match||typeof match!=='object')return {status:'invalid_match',provider:'Tavily Search',results:[]};
  if(!apiKey)return {status:'missing_key',provider:'Tavily Search',results:[]};
  const queries=buildMatchQueries(match);if(!queries.length)return {status:'no_query',provider:'Tavily Search',results:[]};
  const seen=new Set(),results=[];let requestErrors=0,attempted=0;
  const diagnostics={returned:0,trusted:0,teamsMatched:0,matchMatched:0};
  // Prefer full match-specific material from Coaches’ Voice, The Guardian, or
  // The Athletic. Keep all three in the source pool; Guardian reporting counts
  // as analysis only when its extracted text contains substantial tactical detail.
  const preferredNames=['The Guardian','Coaches’ Voice','The Athletic'];
  for(let i=0;i<preferredNames.length;i++){
    attempted++;
    const onlyPreferred=name=>name===preferredNames[i];
    try{results.push(...collectResults(await request(queries[i],{apiKey,fetchImpl,domains:domainsForQuery(i)}),match,diagnostics,seen,onlyPreferred));}
    catch{requestErrors++;}
  }
  const preferredUseful=results.some(r=>r.type==='analysis'&&r.contentAvailable&&preferredNames.includes(r.publisher));
  let strategy='The Guardian / Coaches’ Voice / The Athletic';
  if(!preferredUseful){
    attempted++;
    strategy='مصادر بديلة موثوقة بعد عدم توفر نص تكتيكي كافٍ من Coaches’ Voice أو The Guardian أو The Athletic';
    try{results.push(...collectResults(await request(queries[3],{apiKey,fetchImpl,domains:domainsForQuery(3)}),match,diagnostics,seen));}
    catch{requestErrors++;}
  }
  results.sort((a,b)=>sourcePriority(a)-sourcePriority(b)||a.publisher.localeCompare(b.publisher));
  const status=results.length?'ok':requestErrors===attempted?'search_failed':'no_match_sources';
  return {status,provider:'Tavily Search',queries:attempted,results:results.slice(0,Math.max(1,Math.min(10,maxResults))),errors:requestErrors,diagnostics,strategy,preferredMaterialAvailable:preferredUseful};
}
export { SOURCES as TRUSTED_MATCH_SOURCES, domainInfo };
