/* Match-specific source discovery via Tavily Search API.
   Existing trusted publishers stay in place; official club domains are additive. */
import { guardianExactReport, nextDayIso } from './korova-guardian-tactical.mjs';
import { skyItaliaExactReport, italpressExactReport } from './korova-sky-italia-tactical.mjs';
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
// Additional editorial publishers for the same-day tactical path only. A match
// recap from these publishers is not automatically a tactical source.
const REGIONAL_TACTICAL = [
 {name:'Italpress',type:'media',hosts:['italpress.com']},
 {name:'El País',type:'media',hosts:['elpais.com']},
 {name:'Sky Sport Italia',type:'media',hosts:['sport.sky.it']},
 {name:'A Bola',type:'media',hosts:['abola.pt']},
];
const ALIASES = new Map([
  ['ليفربول',['Liverpool','Liverpool FC']],['مانشستر يونايتد',['Manchester United','Man United','Man Utd','United']],['مانشستر سيتي',['Manchester City','Man City']],['أرسنال',['Arsenal']],['تشيلسي',['Chelsea']],['توتنهام هوتسبير',['Tottenham','Tottenham Hotspur','Spurs']],['نيوكاسل يونايتد',['Newcastle United','Newcastle']],
  ['أستون فيلا',['Aston Villa','Villa']],['بورنموث',['Bournemouth']],['برينتفورد',['Brentford']],['برايتون',['Brighton','Brighton & Hove Albion']],['بيرنلي',['Burnley']],['كريستال بالاس',['Crystal Palace','Palace']],['إيفرتون',['Everton']],['فولهام',['Fulham']],['ليدز يونايتد',['Leeds United','Leeds']],['نوتنغهام فورست',['Nottingham Forest','Nottm Forest','Forest']],['سندرلاند',['Sunderland']],['وست هام يونايتد',['West Ham','West Ham United']],['وولفرهامبتون واندررز',['Wolves','Wolverhampton','Wolverhampton Wanderers']],['إيبسويتش تاون',['Ipswich Town','Ipswich']],
  ['ريال مدريد',['Real Madrid']],['برشلونة',['Barcelona','FC Barcelona']],['أتلتيكو مدريد',['Atletico Madrid','Atlético Madrid']],['أتلتيك بلباو',['Athletic Bilbao','Athletic Club','Athletic']],['ريال سوسيداد',['Real Sociedad','Sociedad']],['ريال بيتيس',['Real Betis','Betis']],['فياريال',['Villarreal']],['إشبيلية',['Sevilla']],['فالنسيا',['Valencia']],['خيتافي',['Getafe']],['أوساسونا',['Osasuna']],['رايو فايكانو',['Rayo Vallecano','Rayo']],['مايوركا',['Mallorca','Real Mallorca']],['سيلتا فيغو',['Celta Vigo','Celta']],['ألافيس',['Alaves','Deportivo Alaves']],['إسبانيول',['Espanyol','RCD Espanyol']],['ليغانيس',['Leganes']],['بلد الوليد',['Real Valladolid','Valladolid']],['إلتشي',['Elche']],['ريال أوفييدو',['Real Oviedo','Oviedo']],['لاس بالماس',['Las Palmas']],['جيرونا',['Girona']],
  ['بايرن ميونخ',['Bayern Munich','Bayern München','FC Bayern']],['بوروسيا دورتموند',['Borussia Dortmund','Dortmund','BVB']],['باير ليفركوزن',['Bayer Leverkusen','Leverkusen']],['لايبزيغ',['RB Leipzig','Leipzig']],['شتوتغارت',['Stuttgart']],['آينتراخت فرانكفورت',['Eintracht Frankfurt','Frankfurt']],['فرايبورغ',['Freiburg','SC Freiburg']],['هوفنهايم',['Hoffenheim']],['ماينتس',['Mainz','Mainz 05']],['أوغسبورغ',['Augsburg']],['يونيون برلين',['Union Berlin']],['فيردر بريمن',['Werder Bremen','Bremen']],['بوخوم',['Bochum']],['هايدنهايم',['Heidenheim']],['سانت باولي',['St. Pauli','St Pauli']],['كولون',['FC Koln','FC Köln','Köln','Koln','Cologne','FC Cologne']],['هامبورغ',['Hamburg','HSV']],['هولشتاين كيل',['Holstein Kiel','Kiel']],['بوروسيا مونشنغلادباخ',['Borussia Monchengladbach','Monchengladbach','Gladbach']],
  ['يوفنتوس',['Juventus']],['إنتر ميلان',['Inter Milan','Inter']],['ميلان',['AC Milan','Milan']],['نابولي',['Napoli']],['روما',['Roma','AS Roma']],['لاتسيو',['Lazio']],['أتالانتا',['Atalanta']],['فيورنتينا',['Fiorentina']],['بولونيا',['Bologna']],['تورينو',['Torino']],['أودينيزي',['Udinese']],['جنوى',['Genoa']],['كالياري',['Cagliari']],['هيلاس فيرونا',['Hellas Verona','Verona']],['إمبولي',['Empoli']],['ليتشي',['Lecce']],['مونزا',['Monza']],['بارما',['Parma']],['كومو',['Como']],['ساسولو',['Sassuolo']],['بيزا',['Pisa']],
  ['باريس سان جيرمان',['Paris Saint-Germain','PSG']],['مارسيليا',['Marseille','Olympique Marseille']],['ليون',['Lyon','Olympique Lyon']],['موناكو',['Monaco','AS Monaco']],['ليل',['Lille','LOSC']],['نيس',['Nice','OGC Nice']],['رين',['Rennes','Stade Rennais']],['لانس',['Lens','RC Lens']],['ستاد ريمس',['Reims','Stade de Reims']],['تولوز',['Toulouse']],['نانت',['Nantes']],['أنجيه',['Angers']],['أوكسير',['Auxerre']],['ستراسبورغ',['Strasbourg']],['لوهافر',['Le Havre']],['بريست',['Brest']],['سانت إتيان',['Saint-Etienne','Saint Etienne','ASSE']],['مونبلييه',['Montpellier']],['باريس إف سي',['Paris FC']],
  ['الترجي التونسي',['Esperance','Esperance de Tunis','Etoile de Tunis','ETT']],['النجم الساحلي',['Etoile Sahel','Etoile du Sahel']],['الملعب التونسي',['Stade Tunisien']],['النادي البنزرتي',['CA Bizertin','Bizertin','Club Atletique Bizertin']],['النادي الأفريقي',['Club Africain']],['الصفاقسي',['CS Sfaxien','Sfax']],['الملعب القابسي',['Stade Gabesien']],['اتحاد بن قردان',['US Ben Guerdane','Ben Guerdane']],['شبيبة القيروان',['JS Kairouan','Kairouan']],
  ['الأهلي',['Al Ahly','Al-Ahly']],['الأهلي المصري',['Al Ahly','Al Ahly SC']],['البنك الأهلي',['National Bank of Egypt','National Bank SC']],['بترول أسيوط',['Petro Asyut','Petroleum Assiut','Asyut Petroleum']],['سموحة',['Smouha','Smouha SC']],['سبورتينغ براغا',['Sporting Braga','SC Braga','Braga']],['إسبانيول',['Espanyol','RCD Espanyol']],['الزمالك',['Zamalek']],['بيراميدز',['Pyramids','Pyramids FC']],['الإسماعيلي',['Ismaily']],['المصري',['Al Masry','Masry']],
  ['الوداد الرياضي',['Wydad','Wydad Casablanca']],['الرجاء الرياضي',['Raja Casablanca','Raja']],['الجيش الملكي',['AS FAR','FAR Rabat']],['نهضة بركان',['RS Berkane','Berkane']],['اتحاد طنجة',['IR Tanger','Tanger']],['حسنية أكادير',['Hassania Agadir']],['الفتح الرباطي',['FUS Rabat']],
  ['اتحاد العاصمة',['USM Alger','USM Algeres']],['اتحاد الجزائر',['USM Alger']],['شبيبة القبائل',['JS Kabylie','Kabylie']],['مولودية الجزائر',['MC Alger','Mouloudia Alger']],['شباب بلوزداد',['CR Belouizdad','Belouizdad']],['مولودية وهران',['MC Oran','Oran']],['شباب قسنطينة',['CS Constantine','Constantine']],['نصر حسين داي',['NA Hussein Dey','Hussein Dey']],['بارادو',['Paradou AC','Paradou']],['جمعية الشلف',['ASO Chlef','Chlef']],
  ['الاتحاد',['Al Ittihad','Ittihad','Al-Ittihad']],['النصر',['Al Nassr','Nassr']],['الهلال',['Al Hilal','Hilal']],['الشباب',['Al Shabab','Shabab']],['أهلي جدة',['Al Ahli','Ahli Jeddah','Al-Ahli Saudi']],['السد',['Al Sadd','Sadd']],['الدحيل',['Al Duhail','Duhail']],
  ['أياكس',['Ajax']],['بنفيكا',['Benfica']],['بورتو',['Porto']],['سبورتينغ لشبونة',['Sporting CP','Sporting Lisbon']],['غلطة سراي',['Galatasaray']],['فنربخشة',['Fenerbahce','Fenerbahçe']],
  ['الجزائر',['Algeria','Algeria national team','Fennecs']],['تونس',['Tunisia','Carthage Eagles']],['المغرب',['Morocco']],['مصر',['Egypt']],['فرنسا',['France']],['إنجلترا',['England']],['إسبانيا',['Spain']],['ألمانيا',['Germany']],['إيطاليا',['Italy']],['البرتغال',['Portugal']],['هولندا',['Netherlands','Holland']],['البرازيل',['Brazil']],['الأرجنتين',['Argentina']],['السنغال',['Senegal']],['نيجيريا',['Nigeria']],['الكاميرون',['Cameroon']],['ساحل العاج',['Ivory Coast','Cote dIvoire','Côte dIvoire']],['غانا',['Ghana']],['مالي',['Mali']],['بوركينا فاسو',['Burkina Faso']],['جنوب إفريقيا',['South Africa']],['السعودية',['Saudi Arabia']],['قطر',['Qatar']],
  ['بلجيكا',['Belgium']],['صربيا',['Serbia']],['اليونان',['Greece']],['النيجر',['Niger']],['كرواتيا',['Croatia']],['النمسا',['Austria']],['سويسرا',['Switzerland']],['تركيا',['Turkey','Türkiye']],['أوكرانيا',['Ukraine']],['بولندا',['Poland']],['السويد',['Sweden']],['النرويج',['Norway']],['الدنمارك',['Denmark']],['فنلندا',['Finland']],['اسكتلندا',['Scotland']],['ويلز',['Wales']],['أيرلندا',['Ireland','Republic of Ireland']],['أيرلندا الشمالية',['Northern Ireland']],['روسيا',['Russia']],['التشيك',['Czech Republic','Czechia']],['رومانيا',['Romania']],['المجر',['Hungary']],['بلغاريا',['Bulgaria']],['سلوفينيا',['Slovenia']],['سلوفاكيا',['Slovakia']],['جورجيا',['Georgia']],['أرمينيا',['Armenia']],['أذربيجان',['Azerbaijan']],['آيسلندا',['Iceland']],['لوكسمبورغ',['Luxembourg']],['إسرائيل',['Israel']],['أستراليا',['Australia']],['اليابان',['Japan']],['كوريا الجنوبية',['South Korea']],['المكسيك',['Mexico']],['الولايات المتحدة',['United States','USA','USMNT']],['كندا',['Canada']],['كوستاريكا',['Costa Rica']],['بنما',['Panama']],['الإكوادور',['Ecuador']],['تشيلي',['Chile']],['الأوروغواي',['Uruguay']],['كولومبيا',['Colombia']],['بيرو',['Peru']],
  ['ماميلودي سونداونس إف سي',['Mamelodi Sundowns','Sundowns']],['ماميلودي سونداونس',['Mamelodi Sundowns','Sundowns']],['أورلاندو بايرتس',['Orlando Pirates']],['كايزر تشيفز',['Kaizer Chiefs']],['الهلال السوداني',['Al Hilal Omdurman','Al Hilal Sudan']],['المريخ',['Al Merrikh']],['بيترو أتلتيكو',['Petro Atletico','Petro de Luanda']],['وفاق سطيف',['ES Setif','Entente Setif']],['أولمبياكوس',['Olympiacos','Olympiakos']],['باناثينايكوس',['Panathinaikos']],['باوك',['PAOK']],['ريد ستار',['Red Star Belgrade','Crvena Zvezda']],['بارتيزان',['Partizan Belgrade','Partizan']],['بشكتاش',['Besiktas']],['كلوب بروج',['Club Brugge','Brugge']],['أندرلخت',['Anderlecht']],['أيندهوفن',['PSV','PSV Eindhoven']],['فينورد',['Feyenoord']],['ألكمار',['AZ Alkmaar','AZ']],['سيلتيك',['Celtic']],['رينجرز',['Rangers']],['ريد بول سالزبورغ',['RB Salzburg','Salzburg']],['يونغ بويز',['Young Boys']],['بازل',['FC Basel','Basel']],['فاسكو دي غاما',['Vasco da Gama','Vasco']],['شابيكوينسي',['Chapecoense']],['فلامنغو',['Flamengo']],['بالميراس',['Palmeiras']],['سانتوس',['Santos']],['ساو باولو',['Sao Paulo']],['بوكا جونيورز',['Boca Juniors','Boca']],['ريفر بليت',['River Plate','River']],
  ['هال سيتي',['Hull City','Hull']],['فنار باغجه',['Fenerbahce','Fenerbahçe']],['ليستر سيتي',['Leicester City','Leicester']],['ساوثهامبتون',['Southampton']],['واتفورد',['Watford']],['نوريتش سيتي',['Norwich City','Norwich']],['ميدلزبره',['Middlesbrough']],['وست بروميتش ألبيون',['West Bromwich Albion','West Brom']],['شيفيلد يونايتد',['Sheffield United']],['شيفيلد وينزداي',['Sheffield Wednesday']],['بلاكبيرن روفرز',['Blackburn Rovers','Blackburn']],['سوانزي سيتي',['Swansea City','Swansea']],['كارديف سيتي',['Cardiff City','Cardiff']],['ديربي كاونتي',['Derby County','Derby']],['بريستون نورث إند',['Preston North End','Preston']],['كوينز بارك رينجرز',['Queens Park Rangers','QPR']],['ميلوول',['Millwall']],['هدرسفيلد تاون',['Huddersfield Town','Huddersfield']],['لوتون تاون',['Luton Town','Luton']],['ستوك سيتي',['Stoke City','Stoke']],['بلاكبول',['Blackpool']],['تشارلتون أثلتيك',['Charlton Athletic','Charlton']],['إكزتر سيتي',['Exeter City','Exeter']],['أكسفورد يونايتد',['Oxford United']],['بريستول سيتي',['Bristol City']],['وست هام',['West Ham','West Ham United']],['توتنهام',['Tottenham','Spurs']],['أولمبيك ليون',['Olympique Lyon','Lyon']],['أولمبيك مرسيليا',['Olympique Marseille','Marseille']],['الجيش الملكي المغربي',['AS FAR','FAR Rabat']],['نيوكاسل',['Newcastle United','Newcastle']]
]);
const clean = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const AUTO_ALIASES = new Map([['كوفنتري سيتي',['Coventry City','Coventry']],['سلتا فيغو',['Celta Vigo','Celta']],['يوفنتوس',['Juve']]]);
function domainInfo(raw,automatic=false) {
  try { const host=new URL(raw).hostname.toLowerCase().replace(/^www\./,''); const source=(automatic?[...SOURCES,...REGIONAL_TACTICAL]:SOURCES).find(s=>s.hosts.some(h=>host===h||host.endsWith('.'+h)));return source?{host,source}:null; } catch { return null; }
}
function aliasesFor(match,side,automatic=false) {
  const team=String(match?.[side]??'').trim();
  // Tolerate worker name decorations: strip a leading "نادي"/"منتخب" and trailing
  // words like "إف سي"/"كرة القدم" so "ماميلودي سونداونس إف سي" still hits a
  // "ماميلودي سونداونس" map key.
  const trimmed=[team];
  let core=team.replace(/^(نادي|منتخب|فريق)\s+/,'').trim();
  if(core&&core!==team)trimmed.push(core);
  const words=core.split(/\s+/).filter(Boolean);
  for(let drop=1;drop<=2&&words.length-drop>=2;drop++)trimmed.push(words.slice(0,words.length-drop).join(' '));
  const candidates=[...trimmed,match?.[`${side}_en`],match?.[`${side}_name_en`],match?.[`${side}_team_name_en`],...trimmed.flatMap(x=>[...(ALIASES.get(x)||[]),...(automatic?AUTO_ALIASES.get(x)||[]:[])])].filter(Boolean).map(String);
  // Expand both Arabic->English and English->Arabic aliases so short provider labels
  // (e.g. Man Utd) still match the full club name used in a report.
  const normalized=new Set(candidates.map(clean));
  for(const [local,variants] of ALIASES){if(normalized.has(clean(local))||variants.some(v=>normalized.has(clean(v))))candidates.push(local,...variants);}
  // Head-word expansion: headlines often use the distinctive part only
  // ("Bayern ease past Atlético"), so add the longest non-generic word of each alias.
  const stop=new Set(['united','city','club','athletic','county','hotspur','wanderers','rovers','town','afc','national','team','real','olympique','borussia','inter','dynamo','sporting','state','calcio','football','soccer','madrid','manchester','يونايتد','سيتي','روفرز','هوتسبير','تاون','أثلتيك','كلوب','نادي','مدريد','مانشستر']);
  for(const v of [...candidates]){const words=clean(v).split(' ').filter(w=>w.length>=5&&!stop.has(w));words.sort((a,b)=>b.length-a.length);if(words.length)candidates.push(words[0]);}
  return [...new Set(candidates.map(clean).filter(Boolean))];
}
function mentions(text,aliases){
  const tokens=clean(text).split(' ').filter(Boolean);
  return aliases.some(alias=>{const phrase=alias.split(' ').filter(Boolean);if(!phrase.length)return false;for(let i=0;i<=tokens.length-phrase.length;i++){const first=tokens[i]===phrase[0]||(phrase[0].startsWith('ال')&&tokens[i]===`و${phrase[0]}`);if(first&&phrase.slice(1).every((word,j)=>tokens[i+j+1]===word))return true;}return false;});
}
function exactMatchBasis(item,match,title,automatic=false,allowNextDay=false){
  // Exact fixture date in headline/URL is strongest. Score is NEVER sufficient:
  // it caused an unrelated 2022 Liverpool–United 4-0 article to pass for a 2026 fixture.
  const rawIdentity=`${title} ${item?.url??''}`;const t=clean(rawIdentity);const date=String(match?.date??'').slice(0,10);let dateHit=false;
  if(date){const parts=date.split('-');dateHit=t.includes(clean(date))||t.includes(clean(parts.join(' ')));if(parts.length===3){const [y,mo,d]=parts.map(Number);const dt=new Date(Date.UTC(y,mo-1,d));const fullEn=clean(new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(dt));const shortEn=clean(new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(dt));const dayMonth=clean(new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',timeZone:'UTC'}).format(dt));const monLong=new Intl.DateTimeFormat('en-US',{month:'long',timeZone:'UTC'}).format(dt);const mon3=new Intl.DateTimeFormat('en-US',{month:'short',timeZone:'UTC'}).format(dt);const dd=String(d).padStart(2,'0');dateHit=dateHit||t.includes(fullEn)||t.includes(shortEn)||(!automatic&&t.includes(dayMonth))||t.includes(clean(`${y} ${mon3} ${d}`))||t.includes(clean(`${y} ${mon3} ${dd}`))||t.includes(clean(`${y} ${monLong} ${d}`))||t.includes(clean(`${d} ${mon3} ${y}`))||t.includes(clean(`${dd} ${mon3} ${y}`))||t.includes(clean(`${d} ${monLong} ${y}`));}}
  if(dateHit)return 'date';
  // Otherwise require a real publication timestamp close to the fixture AND a fixture/report-style title.
  const padded=` ${t} `;const headlineContext=[' match ',' report ',' fixture ',' highlights ',' recap ',' vs ',' v ',' game ',' live ',' liveblog ',' box score ',' statistics ',' tactical ',' analysis ',' breakdown ','مباراة','مواجهة','تقرير','تحليل','ملخص','مباشر','إحصاءات'].some(term=>padded.includes(term))||(automatic&&/analyse tactique|analisi tattica|analisis tactico|analise tatica|taktikanalyse/.test(t));
  const publishedRaw=item?.published_date??item?.publishedDate??'';const published=new Date(publishedRaw);const matchDay=new Date(`${date}T00:00:00Z`);
  if(headlineContext&&Number.isFinite(published.getTime())&&Number.isFinite(matchDay.getTime())){const diff=(published-matchDay)/86400000;const pubDay=new Date(published.getTime()+3600000).toISOString().slice(0,10);const sameOrNext=pubDay===date||(allowNextDay&&pubDay===nextDayIso(date));if(automatic ? sameOrNext : diff>=-1&&diff<=3)return 'publication-date';}
  return '';
}
function canonicalUrl(raw){
  try{const u=new URL(raw);u.hash='';for(const key of [...u.searchParams.keys()])if(/^utm_/i.test(key)||['fbclid','gclid','ref','eafs_enabled'].includes(key.toLowerCase()))u.searchParams.delete(key);u.pathname=u.pathname.replace(/\/$/,'')||'/';return u.toString();}catch{return String(raw||'');}
}
function resultType(source,item,title,url,full,automatic=false){
  const t=clean(`${title} ${url}`);
  if(automatic&&source.type==='official'&&['FIFA','FIFA Training Centre','UEFA','CAF','CONMEBOL','AFC','Premier League','LaLiga','Serie A','Bundesliga','Ligue 1'].includes(source.name)&&full.length>=800&&/technical report|tactical analysis|tactical insight|in the zone|coaching analysis|analyse tactique|analisis tactico|analisi tattica|analise tatica|taktikanalyse|تحليل تكتيكي|تقرير فني/.test(t)&&(/press|build up|transition|defensive block|overload|half space|bloc defensif|relance|pression|presion|salida de balon|costruzione|spielaufbau|construcao|الضغط|البناء|التحول|الكتلة الدفاعية/.test(clean(full))))return 'analysis';
  if(source.name==='The Guardian'){
    // A Guardian page is normally press coverage. Promote only a substantial,
    // match-specific report with multiple tactical signals in extracted text.
    const text=clean(full);
         const signals=[/press|pressing|pressure|pressed/.test(text),(/formation|shape|back five|five man defence|five man defense/.test(text)||automatic&&/compact|drop(?:ped)? (?:ever )?deeper/.test(text)),/defen[cs]|backtracking|covering defender|centre back|center back/.test(text),/midfield|channel|space|wide|width|build up|transition|counter attack/.test(text),/tactic|tactical|overload|marking|line of/.test(text)];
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
// The nightly route must query the publisher whose domain is actually selected.
// Keep the other callers' request sequence unchanged.
export function buildAutomaticMatchQueries(match){
  const display=side=>aliasesFor(match,side,true).find(x=>/[a-z]/i.test(x))||String(match?.[side]??'').trim();
  const date=String(match?.date??'').slice(0,10);
  const score=match?.home_score!=null&&match?.away_score!=null?`${match.home_score}-${match.away_score}`:'';
  const terms=[display('home'),display('away'),date,score].filter(Boolean).join(' ');
  return [`${terms} Guardian match report tactical analysis`,`${terms} Coaches Voice tactical analysis`,`${terms} The Athletic tactical analysis match breakdown`,`${terms} tactical analysis technical report official analyse tactique تحليل تكتيكي`];
}
function regionalTacticalQuery(match){
  const context=clean(`${match.league_name??match.league??''} ${match.country_name??''}`.replace(/[إأآ]/g,'ا'));
  const latin=side=>aliasesFor(match,side,true).find(x=>/[a-z]/i.test(x))||String(match[side]??'').trim();
  const arabic=/(?:مصر|جزائر|الجزائري|المصري|تونس|المغرب|السعودي|افريقيا|أفريقيا|كاف|\bcaf\b|\begypt\b|\balgeria\b)/i.test(context);
  const country=/(?:الايطالي|ايطاليا|serie a|italy)/.test(context)?['analisi tattica pressione costruzione','legaseriea.it','figc.it','sport.sky.it','italpress.com']:
    /(?:الاسباني|اسبانيا|la liga|laliga|spain)/.test(context)?['análisis táctico presión salida de balón','laliga.com','rfef.es','elpais.com','marca.com','as.com']:
    /(?:الفرنسي|فرنسا|ligue 1|france)/.test(context)?['analyse tactique pressing relance','ligue1.com','fff.fr']:
    /(?:الالماني|المانيا|bundesliga|germany)/.test(context)?['Taktikanalyse Pressing Spielaufbau','bundesliga.com','dfb.de']:
    /(?:البرتغالي|البرتغال|portugal|liga portugal)/.test(context)?['análise tática pressão construção','uefa.com','abola.pt']:
    ['tactical analysis coaching breakdown','uefa.com','premierleague.com','fifatrainingcentre.com'];
  const [focus,...hosts]=arabic?['تحليل تكتيكي تقرير فني الضغط وبناء اللعب','cafonline.com','fifa.com','faf.dz','lfp.dz']:country;
  const teams=arabic?[match.home,match.away]:[latin('home'),latin('away')];
  return {query:[...teams,match.date,focus].filter(Boolean).join(' '),domains:[...new Set([...hosts,'theanalyst.com','totalfootballanalysis.com','spielverlagerung.com'])]};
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
function regionalAnalysis(match,item,title,description,url,body,home,away,allowNextDay=false){
  const headline=`${title} ${description}`;
  const stamp=item?.published_date??item?.publishedDate;
  if(stamp){
    const pub=Date.parse(stamp),kick=Date.parse(`${match.time??''}+01:00`);
    const pubDay=new Date(pub+3600000).toISOString().slice(0,10);
    if(!Number.isFinite(pub)||!Number.isFinite(kick)||pub<kick+75*60000||(pubDay!==match.date&&!(allowNextDay&&pubDay===nextDayIso(match.date))))return false;
  }
  if(!mentions(title,home)||!mentions(title,away)||body.length<1100)return false;
  if(/liveblog|live-blog|\b(?:em direto|en directo|ao vivo|minuto a minuto|in diretta|pagelle|antevisao|previa|pronostico|provabili)\b/i.test(clean(`${title} ${url}`))||/\/(?:video|partite|live)\//i.test(url))return false;
  const h=Number(match.home_score),a=Number(match.away_score);
  if(![h,a].every(x=>Number.isInteger(x)&&x>=0&&x<=50))return false;
  const scores=[...headline.matchAll(/(?<!\d)(\d{1,2})\s*[-–]\s*(\d{1,2})(?!\d)/g)];
  const trimAliases=xs=>xs.filter(x=>!/^(?:city|united|real|sporting|club|fc|sc|athletic)$/.test(x));
  const hh=trimAliases(home).filter(x=>!away.includes(x)),aa=trimAliases(away).filter(x=>!home.includes(x));
  const order=(prefix,first,second)=>{
    const text=` ${clean(prefix)} `;
    const left=first.map(x=>text.indexOf(` ${x} `)).filter(i=>i>=0);
    const right=second.map(x=>text.indexOf(` ${x} `)).filter(i=>i>=0);
    return left.length&&right.length&&Math.min(...left)<Math.min(...right);
  };
  const ordered=score=>{const x=Number(score[1]),y=Number(score[2]);
    if(h===a)return x===h&&y===a;
    // For a non-draw, team order and the score must agree in the same headline.
    const prefix=headline.slice(0,score.index);
    return x===h&&y===a&&order(prefix,hh,aa)||x===a&&y===h&&order(prefix,aa,hh);
  };
  if(!scores.some(ordered))return false;
  const paragraphs=[...new Set(body.split(/(?<=[.!?])\s+/u).map(clean))].filter(x=>x.length>=40);
  const signals=[/presion|pression|pressao|pressing/,/salida de balon|construccion|costruzione|construcao|sa[ií]da de bola|impostazione/,/bloque|blocco|bloco|compact/,/transicion|transizione|transicao|ripartenza|contra ataque/,/entre lineas|tra le linee|entre linhas|profundidad|profondita|profundidade/,/laterales|laterais|fascia|banda|carril/,/cobertura|marcaje|marcatura|marcacao/];
  return signals.filter(re=>re.test(clean(body))).length>=3&&paragraphs.filter(p=>signals.some(re=>re.test(p))).length>=3&&[home,away].every(side=>paragraphs.some(p=>mentions(p,side)&&signals.some(re=>re.test(p))));
}
function collectResults(items,match,diagnostics,seen,allowedPublisher=null,automatic=false,allowNextDay=false){
  const homeAliases=aliasesFor(match,'home',automatic),awayAliases=aliasesFor(match,'away',automatic),results=[];
  const scoreTokens=match?.home_score!=null&&match?.away_score!=null?[clean(`${match.home_score}-${match.away_score}`),clean(`${match.away_score}-${match.home_score}`)]:[];
  for(const item of items){
    diagnostics.returned++;
    const info=domainInfo(item.url,automatic);if(!info||(allowedPublisher&&!allowedPublisher(info.source.name)))continue;
    const regional=REGIONAL_TACTICAL.includes(info.source);
    diagnostics.trusted++;
    const title=escSnippet(item.title),description=escSnippet(item.description||item.content||'');
    const extracted=plainText(item.raw_content||'');
    const body=extracted||description;
    const identityText=`${title} ${item.url||''} ${description} ${extracted.slice(0,600)}`;
    const identityClean=clean(identityText);
    const scoreIdentity=clean(`${title} ${item.url||''}`);
    const homeHit=mentions(identityText,homeAliases),awayHit=mentions(identityText,awayAliases);
    if(!homeHit&&!awayHit)continue;
    const basis=exactMatchBasis(item,match,title,automatic,allowNextDay);
    if(automatic&&(!homeHit||!awayHit))continue;
    if(homeHit&&awayHit){
      if(!basis)continue;
      diagnostics.teamsMatched++;diagnostics.matchMatched++;
    }else{
      // One team only: accept only with the fixture date inside headline/URL AND the
      // exact scoreline — together they pin the fixture without needing both names.
      if(basis!=='date')continue;
      if(!scoreTokens.some(s=>s&&scoreIdentity.includes(s)))continue;
      diagnostics.teamsMatched++;diagnostics.matchMatched++;
    }
    const url=String(item.url||''),canonical=canonicalUrl(url);if(!/^https:\/\//i.test(url)||seen.has(canonical))continue;seen.add(canonical);
    let type=regional?'media':resultType(info.source,item,title,url,extracted,automatic);
    if(regional&&regionalAnalysis(match,item,title,description,url,extracted,homeAliases,awayAliases,allowNextDay))type='analysis';
    results.push({title:title||info.source.name,url,publisher:info.source.name,domain:info.host,type,date:escSnippet(item.published_date||item.page_age||item.age||''),snippet:description,body:body.slice(0,7000),contentAvailable:extracted.length>=800,matchBasis:basis,provider:'Tavily Search'});
  }
  return results;
}
export async function findMatchSpecificSources(match,{apiKey=process.env.TAVILY_API_KEY,fetchImpl=fetch,maxResults=5,automatic=false,allowNextDay=false,directNow,directCache}={}){
  if(!match||typeof match!=='object')return {status:'invalid_match',provider:'Tavily Search',results:[]};
  if(!apiKey)return {status:'missing_key',provider:'Tavily Search',results:[]};
  const queries=automatic?buildAutomaticMatchQueries(match):buildMatchQueries(match);if(!queries.length)return {status:'no_query',provider:'Tavily Search',results:[]};
  const seen=new Set(),results=[];let requestErrors=0,attempted=0;
  const diagnostics={returned:0,trusted:0,teamsMatched:0,matchMatched:0};
  // Prefer full match-specific material from Coaches’ Voice, The Guardian, or
  // The Athletic. Keep all three in the source pool; Guardian reporting counts
  // as analysis only when its extracted text contains substantial tactical detail.
  const preferredNames=['The Guardian','Coaches’ Voice','The Athletic'];
  for(let i=0;i<preferredNames.length;i++){
    attempted++;
    const onlyPreferred=name=>name===preferredNames[i];
    try{results.push(...collectResults(await request(queries[i],{apiKey,fetchImpl,domains:domainsForQuery(i)}),match,diagnostics,seen,onlyPreferred,automatic,allowNextDay));}
    catch{requestErrors++;}
  }
  const preferredUseful=results.some(r=>r.type==='analysis'&&r.contentAvailable&&preferredNames.includes(r.publisher));
  let strategy='The Guardian / Coaches’ Voice / The Athletic';
  if(!preferredUseful){
    attempted++;
    strategy='مصادر بديلة موثوقة بعد عدم توفر نص تكتيكي كافٍ من Coaches’ Voice أو The Guardian أو The Athletic';
    try{results.push(...collectResults(await request(queries[3],{apiKey,fetchImpl,domains:domainsForQuery(3)}),match,diagnostics,seen,null,automatic,allowNextDay));}
    catch{requestErrors++;}
  }
  if(automatic&&!results.some(r=>r.type==='analysis'&&r.contentAvailable)){
    attempted++;
    const regional=regionalTacticalQuery(match);
    try{results.push(...collectResults(await request(regional.query,{apiKey,fetchImpl,domains:regional.domains}),match,diagnostics,new Set(),null,true,allowNextDay));}
    catch{requestErrors++;}
  }
  const usable=r=>Number(r.type==='analysis'&&r.contentAvailable);
  results.sort((a,b)=>(automatic?usable(b)-usable(a):0)||sourcePriority(a)-sourcePriority(b)||a.publisher.localeCompare(b.publisher));
  const emitted=new Set();
  const distinct=automatic?results.filter(x=>{const key=canonicalUrl(x.url);if(emitted.has(key))return false;emitted.add(key);return true;}):results;
  let direct,skyDirect,italpressDirect;
  if(automatic&&Number.isFinite(directNow)&&!distinct.some(r=>r.type==='analysis'&&r.contentAvailable)){
    const rawHome=aliasesFor(match,'home',true),rawAway=aliasesFor(match,'away',true);
    const common=new Set(['united','city','club','sporting','real','athletic','fc','sc','نادي','فريق','اتحاد']);
    const h=rawHome.filter(x=>!common.has(x)&&!rawAway.includes(x));
    const a=rawAway.filter(x=>!common.has(x)&&!rawHome.includes(x));
    const sign=Math.sign(Number(match.home_score)-Number(match.away_score));
    const addDirect=report=>{
      for(const item of report.results){const pos=distinct.findIndex(r=>canonicalUrl(r.url)===canonicalUrl(item.url));if(pos!==-1)distinct.splice(pos,1);distinct.unshift(item);}
    };
    const isSerieA=/(?:serie a|الايطالي)/.test(clean(String(match.league_name??'').replace(/[أإآ]/g,'ا')));
    const italianOptions={fetchImpl,now:directNow,allowNextDay,cache:directCache||new Map(),matchesBoth:s=>mentions(s,h)&&mentions(s,a),matchesSide:(s,side)=>mentions(s,side==='home'?h:a)};
    const report=isSerieA?await skyItaliaExactReport(match,italianOptions):await guardianExactReport(match,{fetchImpl,now:directNow,allowNextDay,cache:directCache||new Map(),
      matchesBoth:s=>mentions(s,h)&&mentions(s,a),
      matchesWinner:s=>{
        if(!sign)return /\b(?:draw|drawn|drew|held)\b/i.test(s);
        const winner=sign>0?h:a,loser=sign>0?a:h;
        const summary=s.split(/\b(?:win|victory|beat|defeat|overcame|prevail(?:ed)?)\b/i);
        if(summary.length<2)return false;
        const before=summary[0],after=summary.slice(1).join(' ');
        if(mentions(before,winner)&&!mentions(before,loser)&&mentions(after,loser))return true;
        // British sports headlines also say "[opponent] ... secured Arsenal's 4-1 victory".
        // The possessive immediately before this score must identify the winning club.
        const owner=before.match(/([\p{L}\p{M} .-]{1,100})['’]s\s+(?:[a-z-]+\s+){0,3}\d+\s*[-–]\s*\d+\s*$/iu)?.[1]||'';
        const words=clean(owner).split(' ');
        return winner.some(x=>words.slice(-x.split(' ').length).join(' ')===x)&&mentions(s,loser);
      },
      isTactical:(title,url,text)=>resultType(SOURCES.find(x=>x.name==='The Guardian'),{},title,url,text,true)==='analysis',
    });
    if(isSerieA)skyDirect=report.status;else direct=report.status;
    addDirect(report);
    if(isSerieA&&!report.results.length){const wire=await italpressExactReport(match,italianOptions);italpressDirect=wire.status;addDirect(wire);}
  }
  const status=distinct.length?'ok':requestErrors===attempted?'search_failed':'no_match_sources';
  return {status,provider:'Tavily Search',queries:attempted,results:distinct.slice(0,Math.max(1,Math.min(10,maxResults))),errors:requestErrors,diagnostics,...(direct?{direct}:{}),...(skyDirect?{skyDirect}:{}),...(italpressDirect?{italpressDirect}:{}),strategy,preferredMaterialAvailable:preferredUseful};
}
export { SOURCES as TRUSTED_MATCH_SOURCES, domainInfo };
