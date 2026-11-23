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
  ['الجزائر',['Algeria','Algeria national team','Fennecs']],['تونس',['Tunisia','Carthage Eagles']],['المغرب',['Morocco']],['مصر',['Egypt']],['فرنسا',['France']],['إنجلترا',['England']],['إسبانيا',['Spain']],['ألمانيا',['Germany']],['إيطاليا',['Italy']],['البرتغال',['Portugal']],['هولندا',['Netherlands','Holland']],['البرازيل',['Brazil']],['الأرجنتين',['Argentina']],['السنغال',['Senegal']],['نيجيريا',['Nigeria']],['الكاميرون',['Cameroon']],['ساحل العاج',['Ivory Coast','Cote dIvoire','Côte dIvoire']],['غانا',['Ghana']],['مالي',['Mali']],['بوركينا فاسو',['Burkina Faso']],['جنوب إفريقيا',['South Africa']],['السعودية',['Saudi Arabia']],['قطر',['Qatar']],
  ['بلجيكا',['Belgium']],['صربيا',['Serbia']],['اليونان',['Greece']],['النيجر',['Niger']],['كرواتيا',['Croatia']],['النمسا',['Austria']],['سويسرا',['Switzerland']],['تركيا',['Turkey','Türkiye']],['أوكرانيا',['Ukraine']],['بولندا',['Poland']],['السويد',['Sweden']],['النرويج',['Norway']],['الدنمارك',['Denmark']],['فنلندا',['Finland']],['اسكتلندا',['Scotland']],['ويلز',['Wales']],['أيرلندا',['Ireland','Republic of Ireland']],['أيرلندا الشمالية',['Northern Ireland']],['روسيا',['Russia']],['التشيك',['Czech Republic','Czechia']],['رومانيا',['Romania']],['المجر',['Hungary']],['بلغاريا',['Bulgaria']],['سلوفينيا',['Slovenia']],['سلوفاكيا',['Slovakia']],['جورجيا',['Georgia']],['أرمينيا',['Armenia']],['أذربيجان',['Azerbaijan']],['آيسلندا',['Iceland']],['لوكسمبورغ',['Luxembourg']],['إسرائيل',['Israel']],['أستراليا',['Australia']],['اليابان',['Japan']],['كوريا الجنوبية',['South Korea']],['المكسيك',['Mexico']],['الولايات المتحدة',['United States','USA','USMNT']],['كندا',['Canada']],['كوستاريكا',['Costa Rica']],['بنما',['Panama']],['الإكوادور',['Ecuador']],['تشيلي',['Chile']],['الأوروغواي',['Uruguay']],['كولومبيا',['Colombia']],['بيرو',['Peru']],
  ['ماميلودي سونداونس إف سي',['Mamelodi Sundowns','Sundowns']],['ماميلودي سونداونس',['Mamelodi Sundowns','Sundowns']],['أورلاندو بايرتس',['Orlando Pirates']],['كايزر تشيفز',['Kaizer Chiefs']],['الهلال السوداني',['Al Hilal Omdurman','Al Hilal Sudan']],['المريخ',['Al Merrikh']],['بيترو أتلتيكو',['Petro Atletico','Petro de Luanda']],['وفاق سطيف',['ES Setif','Entente Setif']],['أولمبياكوس',['Olympiacos','Olympiakos']],['باناثينايكوس',['Panathinaikos']],['باوك',['PAOK']],['ريد ستار',['Red Star Belgrade','Crvena Zvezda']],['بارتيزان',['Partizan Belgrade','Partizan']],['بشكتاش',['Besiktas']],['كلوب بروج',['Club Brugge','Brugge']],['أندرلخت',['Anderlecht']],['أيندهوفن',['PSV','PSV Eindhoven']],['فينورد',['Feyenoord']],['ألكمار',['AZ Alkmaar','AZ']],['سيلتيك',['Celtic']],['رينجرز',['Rangers']],['ريد بول سالزبورغ',['RB Salzburg','Salzburg']],['يونغ بويز',['Young Boys']],['بازل',['FC Basel','Basel']],['فاسكو دي غاما',['Vasco da Gama','Vasco']],['شابيكوينسي',['Chapecoense']],['فلامنغو',['Flamengo']],['بالميراس',['Palmeiras']],['سانتوس',['Santos']],['ساو باولو',['Sao Paulo']],['بوكا جونيورز',['Boca Juniors','Boca']],['ريفر بليت',['River Plate','River']],
  ['هال سيتي',['Hull City','Hull']],['فنار باغجه',['Fenerbahce','Fenerbahçe']],['ليستر سيتي',['Leicester City','Leicester']],['ساوثهامبتون',['Southampton']],['واتفورد',['Watford']],['نوريتش سيتي',['Norwich City','Norwich']],['ميدلزبره',['Middlesbrough']],['وست بروميتش ألبيون',['West Bromwich Albion','West Brom']],['شيفيلد يونايتد',['Sheffield United']],['شيفيلد وينزداي',['Sheffield Wednesday']],['بلاكبيرن روفرز',['Blackburn Rovers','Blackburn']],['سوانزي سيتي',['Swansea City','Swansea']],['كارديف سيتي',['Cardiff City','Cardiff']],['ديربي كاونتي',['Derby County','Derby']],['بريستون نورث إند',['Preston North End','Preston']],['كوينز بارك رينجرز',['Queens Park Rangers','QPR']],['ميلوول',['Millwall']],['هدرسفيلد تاون',['Huddersfield Town','Huddersfield']],['لوتون تاون',['Luton Town','Luton']],['ستوك سيتي',['Stoke City','Stoke']],['بلاكبول',['Blackpool']],['تشارلتون أثلتيك',['Charlton Athletic','Charlton']],['إكزتر سيتي',['Exeter City','Exeter']],['أكسفورد يونايتد',['Oxford United']],['بريستول سيتي',['Bristol City']],['وست هام',['West Ham','West Ham United']],['توتنهام',['Tottenham','Spurs']],['أولمبيك ليون',['Olympique Lyon','Lyon']],['أولمبيك مرسيليا',['Olympique Marseille','Marseille']],['الجيش الملكي المغربي',['AS FAR','FAR Rabat']],['نيوكاسل',['Newcastle United','Newcastle']]
]);
const clean = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function domainInfo(raw) {
  try { const host=new URL(raw).hostname.toLowerCase().replace(/^www\./,''); const source=SOURCES.find(s=>s.hosts.some(h=>host===h||host.endsWith('.'+h)));return source?{host,source}:null; } catch { return null; }
}
function aliasesFor(match,side) {
  const team=String(match?.[side]??'').trim();
  // Tolerate worker name decorations: strip a leading "نادي"/"منتخب" and trailing
  // words like "إف سي"/"كرة القدم" so "ماميلودي سونداونس إف سي" still hits a
  // "ماميلودي سونداونس" map key.
  const trimmed=[team];
  let core=team.replace(/^(نادي|منتخب|فريق)\s+/,'').trim();
  if(core&&core!==team)trimmed.push(core);
  const words=core.split(/\s+/).filter(Boolean);
  for(let drop=1;drop<=2&&words.length-drop>=2;drop++)trimmed.push(words.slice(0,words.length-drop).join(' '));
  const candidates=[...trimmed,match?.[`${side}_en`],match?.[`${side}_name_en`],match?.[`${side}_team_name_en`],...trimmed.flatMap(x=>ALIASES.get(x)||[])].filter(Boolean).map(String);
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
function exactMatchBasis(item,match,title){
  // Exact fixture date in headline/URL is strongest. Score is NEVER sufficient:
  // it caused an unrelated 2022 Liverpool–United 4-0 article to pass for a 2026 fixture.
  const rawIdentity=`${title} ${item?.url??''}`;const t=clean(rawIdentity);const date=String(match?.date??'').slice(0,10);let dateHit=false;
  if(date){const parts=date.split('-');dateHit=t.includes(clean(date))||t.includes(clean(parts.join(' ')));if(parts.length===3){const [y,mo,d]=parts.map(Number);const dt=new Date(Date.UTC(y,mo-1,d));const fullEn=clean(new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(dt));const shortEn=clean(new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(dt));const dayMonth=clean(new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',timeZone:'UTC'}).format(dt));const monLong=new Intl.DateTimeFormat('en-US',{month:'long',timeZone:'UTC'}).format(dt);const mon3=new Intl.DateTimeFormat('en-US',{month:'short',timeZone:'UTC'}).format(dt);const dd=String(d).padStart(2,'0');dateHit=dateHit||t.includes(fullEn)||t.includes(shortEn)||t.includes(dayMonth)||t.includes(clean(`${y} ${mon3} ${d}`))||t.includes(clean(`${y} ${mon3} ${dd}`))||t.includes(clean(`${y} ${monLong} ${d}`))||t.includes(clean(`${d} ${mon3} ${y}`))||t.includes(clean(`${dd} ${mon3} ${y}`))||t.includes(clean(`${d} ${monLong} ${y}`));}}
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
