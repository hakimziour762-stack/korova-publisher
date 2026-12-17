import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTacticalMatch, statValue } from './korova-tactics-engine.mjs';
import { renderTacticalArticle, pitchSvg } from './korova-tactics-render.mjs';
import { verifyMatchArticle } from './korova-match-guard.mjs';
import { publishTacticalMatch, upgradeExistingTacticalPosts, autoPublishFinishedMatches, readMatchWorker } from './korova-tactics-publish.mjs';
import { findMatchSpecificSources, buildMatchQueries } from './korova-tactics-sources.mjs';
import { analyzeMatchWithNvidia, endpointUrl } from './korova-tactics-nim.mjs';
import { analyzeMatchWithCloudflare, accountEndpoint, DEFAULT_MODEL as CF_DEFAULT_MODEL } from './korova-tactics-cloudflare.mjs';
const ENV={GOOGLE_CLIENT_ID:'client',GOOGLE_CLIENT_SECRET:'secret',GOOGLE_REFRESH_TOKEN:'refresh'};
const sampleAnalysis=lookup=>({thesis:'توضح المادة التكتيكية المتاحة أن بنية الفريق تغيّرت في لحظات محددة، مع تجنب نسبة النتيجة إلى عامل واحد.',sections:[{heading:'البناء والتقدم',body:'تربط القراءة بين التنظيم الموصوف في المصدر ومؤشرات المباراة المتاحة، ولا تجزم بمسارات لم توثقها المادة.',source_urls:(lookup.results||[]).slice(0,1).map(x=>x.url)},{heading:'المواجهة المحورية',body:'تُقرأ المواجهة من الأدوار والوقائع المذكورة في المصدر، لا من الاستحواذ وحده أو الرسم الابتدائي فقط.',source_urls:[]},{heading:'أثر الأحداث والحدود',body:'تسلسل الأهداف والتبديلات يحدد سياقاً زمنياً، لكنه لا يكفي لإثبات السببية أو نية المدرب.',source_urls:[]}],limitations:['لا تتوفر بيانات تتبع مواقع اللاعبين.']});
const fakeAnalyze=async(_match,lookup)=>sampleAnalysis(lookup);
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json'}});
const row=(type_en,home,away)=>({type_en,home:String(home),away:String(away)});
function fixture(id='5795521') {return {id,date:'2026-11-22',status:'finished',league_name:'الدوري التجريبي',source:'fotmob',home:'الفريق الأزرق',away:'الفريق الذهبي',home_score:2,away_score:1,home_formation:'4-3-3',away_formation:'3-4-2-1',statistics:[row('Ball possession',61,39),row('Expected goals (xG)',1.8,.7),row('Total shots',16,7),row('Shots on target',6,2),row('Touches in opposition box',27,9),row('Accurate long balls',15,8),row('Tackles',12,18),row('Interceptions',8,6),row('Blocks',3,5),row('Clearances',14,23)],lineups:{home_team:{starting_lineups:[{player:'حارس الأزرق',player_number:1,player_position:'GK',rating:7.2},{player:'قلب الدفاع',player_number:4,player_position:'CB',rating:7.8}]},away_team:{starting_lineups:[{player:'حارس الذهبي',player_number:1,player_position:'GK',rating:6.8}]}},goalscorers:[{time:'12',home_scorer:'مهاجم الأزرق'},{time:'68',away_scorer:'مهاجم الذهبي'}],substitutes:[{time:'60',home_scorer:{in:'بديل الأزرق',out:'جناح الأزرق'}}],cards:[]};}
function network(match,posts=[]){const calls=[];const fetchImpl=async(url,options={})=>{const u=String(url);calls.push({url:u,options});if(u.includes('type=details'))return json({success:true,match});if(u.includes('oauth2.googleapis.com/token'))return json({access_token:'token'});if(u.includes('/blogs/')&&u.includes('/posts?status=LIVE&labels='))return json({items:posts});if(u.includes('/blogs/')&&options.method==='PUT'){const b=JSON.parse(options.body);return json({id:b.id,url:'https://korova.blogspot.com/updated',title:b.title});}if(u.includes('/blogs/')&&options.method==='POST'){const b=JSON.parse(options.body);return json({id:'new-post',url:'https://korova.blogspot.com/new',title:b.title});}throw new Error('Unexpected request '+u);};return{fetchImpl,calls};}

test('reads granular match values without inventing missing statistics',()=>{const m=fixture();assert.equal(statValue(m,'Expected goals (xG)','home'),1.8);assert.equal(statValue(m,'Distance covered','home'),null);const a=analyzeTacticalMatch(m);assert.equal(a.formation.h,'4-3-3');assert.equal(a.roles.home.players.length,2);assert.match(a.coaching.join(' '),/د\.60/);assert.match(a.phases.home.reading,/استحواذ/);});
test('match-specific context reads a red card before the opening goals and the first response substitution',()=>{const m=fixture();m.cards=[{time:'8',away_fault:'مدافع الفريق الذهبي',card:'ريد كارد'}];m.goalscorers=[{time:'10',home_scorer:'مهاجم الأزرق',score:'1 - 0'},{time:'13',home_scorer:'جناح الأزرق',score:'2 - 0'}];m.substitutions=[{time:'22',team:'الفريق الذهبي',player_in:'مدافع بديل',player_out:'مهاجم'}];m.home_form=['W','D','L'];const a=analyzeTacticalMatch(m);assert.equal(a.context.redCards.length,1);assert.ok(a.context.lines.some(x=>x.includes('طُرد مدافع الفريق الذهبي')&&x.includes('قبل البطاقة 0 - 0')));assert.ok(a.context.lines.some(x=>x.includes('الطرد سبق الهدف الأول')&&x.includes('من دون الجزم')));assert.ok(a.context.lines.some(x=>x.includes('أول تبديل مسجل')&&x.includes('د.22')));assert.ok(a.coaching[0].includes('بعد طرد د.8'));assert.ok(a.context.lines.some(x=>x.includes('1 فوز، 1 تعادل، 1 خسارة')));const rendered=renderTacticalArticle(m);assert.ok(rendered.content.includes('أبرز الأحداث')); assert.ok(!rendered.content.includes('ظروف المباراة وسياقها الخاص'));assert.match(rendered.content,/طُرد مدافع الفريق الذهبي/);assert.doesNotMatch(rendered.content,/قبل البطاقة|د\.8/);});
test('data-only article is labeled as a quick report with separate source and depth grades',()=>{const r=renderTacticalArticle(fixture());assert.match(r.content,/<!-- korova-match:5795521 -->/);assert.match(r.content,/<!-- KOROVA_TACTICS_MATCH_ID:5795521;STATS_SOURCE:Worker%20%D8%A7%D9%84%D9%85%D9%88%D9%82%D8%B9 -->/);assert.match(r.content,/مصدر بيانات المباراة: <b>FotMob<\/b> عبر KOROVA Worker/);assert.equal(r.articleType,'quick-report');assert.deepEqual(r.labels,['تقرير-مباراة']);assert.match(r.title,/تقرير المباراة/);assert.equal(r.scores.sourceScore,6);assert.equal(r.scores.depthScore,2);assert.ok(!r.content.includes('تقييم المقال: التوثيق منفصل عن العمق'));assert.match(r.content,/KOROVA_QUICK_REPORT:rich-v2/);assert.ok(!r.content.includes('مواجهة الرسمين: أين يبدأ الاختبار؟'));assert.match(r.content,/<bdi dir="ltr">2 - 1<\/bdi>/);});
test('full-source analysis receives separate evidence scores and uses the agreed Rest Defence translation',()=>{const source={publisher:'The Guardian',type:'analysis',title:'Liverpool match analysis',url:'https://www.theguardian.com/football/2026/nov/22/liverpool-match-report',body:'Full tactical match report '.repeat(50),contentAvailable:true,matchBasis:'date'};const lookup={status:'ok',results:[source]};const analysis=sampleAnalysis(lookup);analysis.thesis='The team maintained Rest Defence after losing possession.';analysis.sections[0].body='قراءة الدفاع المرتد تشرح شكل الفريق عند فقدان الكرة.';const result=renderTacticalArticle(fixture(),{sourceLookup:lookup,tacticalAnalysis:analysis});assert.equal(result.articleType,'tactical');assert.deepEqual(result.labels,['تحليل-تكتيكي']);assert.equal(result.scores.sourceScore,9);assert.equal(result.scores.depthScore,6);assert.ok(result.content.includes('التمركز الدفاعي أثناء الاستحواذ (Rest Defence)'));assert.ok(!result.content.includes('الدفاع المرتد'));assert.ok(!result.content.includes('تقييم المقال: التوثيق منفصل عن العمق'));});

test('full source without a citation in generated prose remains a quick report, not tactical analysis',()=>{const source={publisher:'The Guardian',type:'analysis',title:'Match analysis',url:'https://www.theguardian.com/football/2026/nov/22/match-report',body:'Full extracted tactical text '.repeat(40),contentAvailable:true,matchBasis:'date'};const lookup={status:'ok',results:[source]};const analysis=sampleAnalysis(lookup);analysis.sections.forEach(section=>section.source_urls=[]);const result=renderTacticalArticle(fixture(),{sourceLookup:lookup,tacticalAnalysis:analysis});assert.equal(result.articleType,'quick-report');assert.equal(result.scores.sourceScore,9);assert.equal(result.scores.depthScore,4);assert.match(result.content,/KOROVA_QUICK_REPORT:rich-v2/);assert.doesNotMatch(result.content,/نص تحليلي كامل|مادة الاستدلال/);});

test('formation SVG separates both teams cleanly into opposite pitch halves',()=>{const m=fixture();m.home_formation='4-3-3';m.away_formation='4-4-2';for(const [side,formation] of [['home','4-3-3'],['away','4-4-2']]){const rows=m.lineups[`${side}_team`].starting_lineups;while(rows.length<11)rows.push({player:`${side} player ${rows.length+1}`,player_number:rows.length+1,rating:7});}const svg=pitchSvg(m);const home=[...svg.matchAll(/<g data-side="home"[^>]*data-y="(\d+)"/g)].map(x=>Number(x[1]));const away=[...svg.matchAll(/<g data-side="away"[^>]*data-y="(\d+)"/g)].map(x=>Number(x[1]));assert.equal(home.length,11);assert.equal(away.length,11);assert.ok(home.every(y=>y<390),'all home markers must stay above halfway');assert.ok(away.every(y=>y>390),'all away markers must stay below halfway');});
test('updates the existing post with PUT, preserves other labels and exact legacy markers',async()=>{const old={id:'post-old',url:'https://korova.blogspot.com/old',title:'old',labels:['تحليل-تكتيكي','أخبار'],content:'<!-- korova-match:5795521 --> robotic article'};const n=network(fixture(),[old]);const r=await publishTacticalMatch({matchId:'5795521',env:ENV,fetchImpl:n.fetchImpl,analyzeImpl:fakeAnalyze});assert.equal(r.updated,true);assert.equal(r.articleType,'quick-report');assert.deepEqual(r.labels,['أخبار','تقرير-مباراة']);assert.ok(n.calls.some(c=>c.options.method==='PUT'));const body=JSON.parse(n.calls.find(c=>c.options.method==='PUT').options.body);assert.deepEqual(body.labels,['أخبار','تقرير-مباراة']);assert.match(body.content,/مصدر بيانات المباراة: <b>FotMob<\/b> عبر KOROVA Worker/);});
test('creates a post only if no same-match post exists, with both markers',async()=>{const n=network(fixture());const r=await publishTacticalMatch({matchId:'5795521',env:ENV,fetchImpl:n.fetchImpl,analyzeImpl:fakeAnalyze});assert.equal(r.published,true);assert.equal(r.articleType,'quick-report');assert.deepEqual(r.labels,['تقرير-مباراة']);const body=JSON.parse(n.calls.find(c=>c.options.method==='POST'&&c.url.includes('/blogs/')).options.body);assert.match(body.content,/korova-match:5795521/);assert.match(body.content,/KOROVA_TACTICS_MATCH_ID:5795521/);});
test('upgrade scan skips already converted posts and upgrades legacy markers',async()=>{const old={id:'old',labels:['تحليل-تكتيكي'],content:'<!-- KOROVA_TACTICS_MATCH_ID:5795521;STATS_SOURCE:Worker%20%D8%A7%D9%84%D9%85%D9%88%D9%82%D8%B9 -->old'},done={id:'done',content:'<!-- KOROVA_TACTICS_ENGINE:v1 --><!-- korova-match:12 -->'};const n=network(fixture(),[old,done]);const r=await upgradeExistingTacticalPosts({env:ENV,fetchImpl:n.fetchImpl,limit:5,analyzeImpl:fakeAnalyze});assert.equal(r.eligible,1);assert.equal(r.attempted,1);assert.equal(r.results[0].updated,true);});
test('refuses mismatch before OAuth or Blogger mutation',async()=>{const m=fixture('some-other-id');const n=network(m);await assert.rejects(publishTacticalMatch({matchId:'5795521',env:ENV,fetchImpl:n.fetchImpl}),e=>e.code==='MATCH_ID_MISMATCH');assert.equal(n.calls.length,1);});
test('calls Cloudflare only when a full match-specific tactical text exists, and refuses Blogger writes without its token',async()=>{const n=network(fixture());const findSourcesImpl=async()=>({status:'ok',results:[{publisher:'Coaches’ Voice',type:'analysis',title:'Match tactical analysis',url:'https://www.coachesvoice.com/cv/match-tactics/',body:'Full extracted tactical source. '.repeat(40),contentAvailable:true}]});await assert.rejects(publishTacticalMatch({matchId:'5795521',env:ENV,fetchImpl:n.fetchImpl,findSourcesImpl}),e=>e.code==='CLOUDFLARE_API_TOKEN_MISSING');assert.ok(!n.calls.some(c=>String(c.url).includes('/blogs/')&&(c.options.method==='POST'||c.options.method==='PUT')));});

test('refuses missing OAuth credentials before token network access',async()=>{const n=network(fixture());await assert.rejects(publishTacticalMatch({matchId:'5795521',env:{},fetchImpl:n.fetchImpl}),e=>e.code==='GOOGLE_OAUTH_ENV_MISSING');assert.equal(n.calls.length,1);});

test('scheduled auto-publisher processes only finished Worker matches, deduplicates dates and skips current posts',async()=>{const calls=[];const already={id:'post-99',url:'https://korova.blogspot.com/99',content:'<!-- KOROVA_TACTICS_ENGINE:v1 --><!-- korova-match:99 -->'};const matchRow=(id,date,status='finished')=>({id,date,time:`${date}T12:00`,status,home:'الفريق الأزرق',away:'الفريق الذهبي',home_score:1,away_score:0});const fetchImpl=async(url,options={})=>{const u=String(url);calls.push({url:u,options});if(u.includes('?date=2026-11-22'))return json({matches:[matchRow('99','2026-11-22'),matchRow('100','2026-11-22')]});if(u.includes('?date=2026-11-23'))return json({matches:[matchRow('100','2026-11-22'),matchRow('101','2026-11-23','scheduled'),matchRow('102','2026-11-23','ongoing')]});if(u.includes('type=details'))return json({match:fixture('100')});if(u.includes('oauth2.googleapis.com/token'))return json({access_token:'token'});if(u.includes('/blogs/')&&u.includes('/posts?status=LIVE'))return json({items:[already]});if(u.includes('/blogs/')&&options.method==='POST')return json({id:'new-100',url:'https://korova.blogspot.com/100',title:'auto'});throw new Error('Unexpected request '+u);};const r=await autoPublishFinishedMatches({env:{...ENV,KOROVA_MAJOR_ONLY:'0',KOROVA_PUBLISH_GAP_MS:'0'},fetchImpl,now:new Date('2026-11-23T12:00:00Z'),findSourcesImpl:async()=>({status:'no_match_sources',results:[]})});assert.deepEqual(r.dates,['2026-11-22','2026-11-23']);assert.equal(r.scanned,2);assert.equal(r.eligible,2);assert.equal(r.attempted,1);assert.equal(r.skipped,1);assert.equal(r.results.find(x=>x.matchId==='100').published,true);assert.equal(calls.filter(x=>x.options.method==='POST'&&x.url.includes('/blogs/')).length,1);assert.ok(!calls.some(x=>x.url.includes('matchId=101')||x.url.includes('matchId=102')));});

test('Tavily search only returns match-specific results from approved sources',async()=>{const m=fixture();let calls=0;const fetchImpl=async(url)=>{calls++;assert.match(String(url),/api\.tavily\.com\/search/);return{ok:true,status:200,json:async()=>({results:[{title:'تقرير مباراة 2026-11-22: الفريق الأزرق ضد الفريق الذهبي',url:'https://www.fifa.com/match/report',content:'تقرير عن طرد لاعب الفريق الذهبي قبل الهدف الأول.'},{title:'الفريق الأزرق ضد الفريق الذهبي',url:'https://example.net/match',content:'تغطية غير معتمدة.'},{title:'الفريق الأزرق والفريق الذهبي: تقرير قديم',url:'https://www.bbc.com/sport/football/old',content:'تاريخ 2025-04-01.'},{title:'2026-11-22 الفريق الأزرق والفريق الذهبي: قراءة تكتيكية',url:'https://theanalyst.com/football/tactics/match-report',content:'Red card and tactical analysis.'}]})};};const r=await findMatchSpecificSources(m,{apiKey:'test-key',fetchImpl});assert.equal(r.status,'ok');assert.equal(r.results.length,2);assert.ok(r.results.some(x=>x.publisher==='FIFA'));assert.ok(r.results.some(x=>x.publisher==='The Analyst / Opta'));assert.equal(calls,4);});

test('prioritizes extracted Coaches’ Voice and The Athletic text and skips fallback when useful specialist text exists',async()=>{const m={date:'2026-11-22',home:'Liverpool',away:'Man Utd',home_score:4,away_score:0,league_name:'Premier League'};const requests=[];const full='Tactical analysis of Liverpool against Manchester United. '.repeat(20);const fetchImpl=async(_url,options)=>{const q=JSON.parse(options.body);requests.push(q);const coach=q.include_domains.includes('coachesvoice.com');return{ok:true,status:200,json:async()=>({results:[{title:'Liverpool v Manchester United match tactical analysis 2026-11-22',url:coach?'https://learning.coachesvoice.com/cv/liverpool-united-tactics/':'https://www.nytimes.com/athletic/99999/2026/11/22/liverpool-united-tactics/',raw_content:full,published_date:'2026-11-22'}]})};};const r=await findMatchSpecificSources(m,{apiKey:'test-key',fetchImpl});assert.equal(requests.length,3);assert.equal(r.preferredMaterialAvailable,true);assert.equal(r.results[0].publisher,'Coaches’ Voice');assert.equal(r.results[1].publisher,'The Athletic');assert.equal(r.results[0].contentAvailable,true);assert.ok(r.results[0].body.length>600);});

test('uses full Guardian match-report analysis while retaining The Athletic as a separate source',async()=>{const m={id:'5795521',date:'2026-11-22',home:'Liverpool',away:'Man Utd',home_score:4,away_score:0,league_name:'Premier League'};const tacticalText=('Liverpool applied pressure from the beginning. The report describes the defensive shape, the backtracking defenders, the open channel and spaces, and the change to a five-man defence after the sending off. ').repeat(8);const requests=[];const fetchImpl=async(_url,options)=>{const q=JSON.parse(options.body);requests.push(q);const domains=q.include_domains||[];let results=[];if(domains.includes('theguardian.com'))results=[{title:'Liverpool hand Pochettino nightmare Manchester United start after Yoro sees red 2026-11-22',url:'https://www.theguardian.com/football/2026/nov/22/liverpool-manchester-united-premier-league-match-report',raw_content:tacticalText,published_date:'2026-11-22'}];if(domains.includes('theathletic.com'))results=[{title:'Liverpool vs Manchester United Box Score 2026-11-22',url:'https://www.nytimes.com/athletic/football/game/liverpool-vs-manchester-united/abc',raw_content:'Box score statistics only. '.repeat(50),published_date:'2026-11-22'}];return{ok:true,status:200,json:async()=>({results})};};const r=await findMatchSpecificSources(m,{apiKey:'test-key',fetchImpl});assert.equal(requests.length,3);assert.equal(r.preferredMaterialAvailable,true);const guardian=r.results.find(x=>x.publisher==='The Guardian');const athletic=r.results.find(x=>x.publisher==='The Athletic');assert.equal(guardian.type,'analysis');assert.equal(guardian.contentAvailable,true);assert.ok(athletic);assert.equal(athletic.type,'data');assert.ok(r.results.indexOf(guardian)<r.results.indexOf(athletic));const rendered=renderTacticalArticle(m,{sourceLookup:r,tacticalAnalysis:sampleAnalysis(r)}).content;assert.ok(rendered.includes('تقرير صحفي يتضمن تحليلًا تكتيكيًا'));assert.ok(rendered.includes('The Athletic — Liverpool vs Manchester United Box Score'));});

test('club reports can be verified through full text and publication date, with English team aliases',async()=>{const m={date:'2026-11-22',home:'Liverpool',away:'Man Utd',home_score:4,away_score:0,league_name:'Premier League',cards:[]};const requests=[];const fetchImpl=async(url,options)=>{requests.push(JSON.parse(options.body));return{ok:true,status:200,json:async()=>({results:[{title:'Match report: Liverpool v Manchester United',url:'https://www.manutd.com/en/news/report-liverpool-v-united',description:'A difficult afternoon at Anfield.',raw_content:'Manchester United report from the match against Liverpool.',published_date:'2026-11-22'}]})};};const r=await findMatchSpecificSources(m,{apiKey:'test-key',fetchImpl});assert.equal(r.status,'ok');assert.equal(r.results.length,1);assert.equal(r.results[0].publisher,'Manchester United');assert.equal(r.results[0].matchBasis,'publication-date');assert.equal(requests.length,4);assert.deepEqual(requests[0].include_domains,['theguardian.com']);assert.deepEqual(requests[1].include_domains,['coachesvoice.com']);assert.deepEqual(requests[2].include_domains,['theathletic.com','nytimes.com']);assert.ok(requests[3].include_domains.includes('manutd.com'));assert.ok(requests[3].include_domains.includes('liverpoolfc.com'));assert.equal(r.diagnostics.teamsMatched,1);});

test('search rejects generic pages with incidental teams, dates or scores in body text',async()=>{const m={date:'2026-11-22',home:'Liverpool',away:'Man Utd',home_score:4,away_score:0,league_name:'Premier League'};const fetchImpl=async()=>({ok:true,status:200,json:async()=>({results:[{title:'Premier League clubs summer friendlies and tours',url:'https://www.premierleague.com/news/summer-2026-friendlies',raw_content:'Liverpool and Manchester United played matches. Liverpool 4-0 Manchester United. 2026-11-22.'},{title:'Opta Analyst | Data-Driven Storytelling',url:'https://theanalyst.com',raw_content:'Liverpool Manchester United 2026-11-22 4-0'},{title:'الدوري الإنجليزي: مانشستر سيتي يحسم اللقب',url:'https://www.bbc.com/arabic/articles/example',raw_content:'Liverpool Manchester United 4-0 2026-11-22'},{title:'Liverpool 4-0 Manchester United: match report',url:'https://www.bbc.co.uk/sport/football/live/example',description:'Match report from Anfield.',published_date:'2026-11-22T18:00:00Z'}]})});const r=await findMatchSpecificSources(m,{apiKey:'test-key',fetchImpl});assert.equal(r.status,'ok');assert.equal(r.results.length,1);assert.match(r.results[0].title,/Liverpool 4-0 Manchester United/);});

test('source search does not call the API when no key is configured',async()=>{let calls=0;const r=await findMatchSpecificSources(fixture(),{apiKey:'',fetchImpl:async()=>{calls++;throw new Error('must not call');}});assert.equal(r.status,'missing_key');assert.equal(calls,0);});

test('match-specific citations are visible and only corroborate events already in Worker data',()=>{const m=fixture();m.cards=[{time:'8',away_fault:'مدافع الفريق الذهبي',card:'ريد كارد'}];m.goalscorers=[{time:'10',home_scorer:'مهاجم الأزرق'}];const lookup={status:'ok',results:[{publisher:'FIFA',type:'official',title:'تقرير المباراة: الفريق الأزرق والفريق الذهبي',url:'https://www.fifa.com/report',snippet:'Red card before opening goal'}]};lookup.results.push({publisher:'Coaches’ Voice',type:'analysis',title:'Full tactical analysis',url:'https://learning.coachesvoice.com/cv/example/',body:'Complete analysis. '.repeat(80),contentAvailable:true,matchBasis:'date'});const r=renderTacticalArticle(m,{sourceLookup:lookup,tacticalAnalysis:sampleAnalysis({results:[lookup.results.at(-1)]})});assert.ok(r.content.includes('مصادر تخص هذه المواجهة'));assert.ok(r.content.includes('https://www.fifa.com/report'));assert.ok(r.content.includes('تذكر الطرد'));assert.ok(r.content.includes('تفاصيل الواقعة الرقمية تبقى من Worker'));});

test('match source panel separates FotMob, exact Worker record, and only the verified BBC report',()=>{const m=fixture();m.source='fotmob';const lookup={status:'ok',results:[{publisher:'BBC Sport',type:'media',title:'Liverpool 4-0 Manchester United: Match report',url:'https://www.bbc.co.uk/sport/football/live/example',snippet:'Liverpool and Manchester United match report',matchBasis:'score'}]};lookup.results.push({publisher:'Coaches’ Voice',type:'analysis',title:'Full tactical analysis',url:'https://learning.coachesvoice.com/cv/example/',body:'Complete analysis. '.repeat(80),contentAvailable:true,matchBasis:'date'});const content=renderTacticalArticle(m,{sourceLookup:lookup,tacticalAnalysis:sampleAnalysis({results:[lookup.results[1]]})}).content;const start=content.indexOf('🔎 مصادر تخص هذه المواجهة'),end=content.indexOf('مراجع منهجية',start);const panel=content.slice(start,end);assert.ok(panel.includes('FotMob'));assert.ok(panel.includes('https://www.fotmob.com/matches/liverpool-vs-manchester-united/2ygkcb'));assert.ok(panel.includes('BBC Sport'));assert.ok(panel.includes('مصدر الإحصاءات والأحداث المسجل في Worker'));assert.equal((panel.match(/<li\b/g)||[]).length,4);assert.ok(panel.includes("type=details&amp;matchId=5795521"));assert.ok(!panel.includes('Premier League —'));});

test('quick publisher keeps verified search hits in the internal result, not in a long panel',async()=>{const m=fixture();const n=network(m);const findSourcesImpl=async()=>({status:'ok',provider:'Tavily Search',results:[{publisher:'UEFA',type:'official',title:'تقرير المباراة',url:'https://www.uefa.com/match/report',snippet:''}]});const r=await publishTacticalMatch({matchId:'5795521',env:ENV,fetchImpl:n.fetchImpl,findSourcesImpl,analyzeImpl:fakeAnalyze});assert.equal(r.matchSources.count,1);const body=JSON.parse(n.calls.find(c=>c.options.method==='POST'&&c.url.includes('/blogs/')).options.body);assert.doesNotMatch(body.content,/مصادر تخص هذه المواجهة|https:\/\/www.uefa.com\/match\/report/);});

test('match search query includes this fixture score and red-card circumstance',()=>{const m=fixture();m.cards=[{time:'8',away_fault:'مدافع',card:'ريد كارد'}];const q=buildMatchQueries(m).join(' ');assert.ok(q.includes('2-1'));assert.ok(q.includes('بطاقة حمراء'));});

test('NIM adapter accepts only licensed HTTPS production endpoints and model output with allowed citations',async()=>{assert.throws(()=>endpointUrl('https://integrate.api.nvidia.com/v1/chat/completions'),e=>e.code==='NVIDIA_TRIAL_ENDPOINT_BLOCKED');assert.throws(()=>endpointUrl('http://nim.example/v1'),e=>e.code==='NVIDIA_ENDPOINT_INSECURE');const source={publisher:'Coaches’ Voice',type:'analysis',title:'Liverpool tactical review',url:'https://learning.coachesvoice.com/cv/liverpool-united/',body:'A full extracted source text. '.repeat(30),contentAvailable:true};const payload={thesis:'قراءة تكتيكية مرتبطة بما ورد في المادة المستخرجة.',sections:[{heading:'البناء',body:'توضح المادة تفاصيل بناء اللعب وتوزيع الأدوار بما يتوافق مع الوقائع المتاحة في اللقاء.',source_urls:[source.url,'https://example.org/fake']},{heading:'المواجهة',body:'تظهر المواجهة في المساحات والأدوار المذكورة في المصدر، مع التمييز بين الوقائع التي أمكن توثيقها وما لا يسمح النص المتاح بتعميمه على بقية فترات المباراة.',source_urls:[source.url]},{heading:'التحولات',body:'تُقرأ لحظات التحول على ضوء النص والإحصاءات المتاحة فقط، ولا تُستنتج سببية غير موثقة من مجرد تتابع الأحداث أو تغير النتيجة.',source_urls:[]}],limitations:['لا توجد إحداثيات تمركز.']};let requestBody;const result=await analyzeMatchWithNvidia(fixture(),{status:'ok',strategy:'Coaches Voice',results:[source]},{env:{NVIDIA_API_KEY:'fake-secret',NVIDIA_API_URL:'https://nim.production.example/v1/chat/completions',NVIDIA_MODEL:'nvidia/nemotron-tested'},fetchImpl:async(_url,options)=>{requestBody=JSON.parse(options.body);return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(payload)}}]}),{status:200});}});assert.equal(result.sections.length,3);assert.deepEqual(result.sections[0].source_urls,[source.url]);assert.equal(requestBody.model,'nvidia/nemotron-tested');assert.ok(requestBody.messages[1].content.includes('نص مستخرج ومتاح للتحليل'));});

test('uses KOROVA’s existing configured NVIDIA model when model env is omitted',async()=>{let requestBody;await analyzeMatchWithNvidia(fixture(),{status:'missing_key',results:[]},{env:{NVIDIA_API_KEY:'fake',NVIDIA_API_URL:'https://nim.production.example/v1/chat/completions'},fetchImpl:async(_url,options)=>{requestBody=JSON.parse(options.body);return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(sampleAnalysis({results:[]}))}}]}),{status:200});}});assert.equal(requestBody.model,'nvidia/nemotron-3-ultra-550b-a55b');});

test('NIM-backed tactical section is rendered with safe citations and replaces generic fallback prose',()=>{const lookup={status:'ok',results:[{publisher:'Coaches’ Voice',type:'analysis',title:'Tactical analysis',url:'https://learning.coachesvoice.com/cv/example/',snippet:'',body:'Extracted text',contentAvailable:true,matchBasis:'date'}]};const ai=sampleAnalysis(lookup);ai.sections[0].source_urls.push('https://outside.example/evil');const rendered=renderTacticalArticle(fixture(),{sourceLookup:lookup,tacticalAnalysis:ai});assert.ok(rendered.content.includes('قراءة تكتيكية مستندة إلى المادة المتاحة'));assert.ok(rendered.content.includes('تربط القراءة بين التنظيم الموصوف'));assert.ok(rendered.content.includes('https://learning.coachesvoice.com/cv/example/'));assert.ok(!rendered.content.includes('https://outside.example/evil'));assert.ok(!rendered.content.includes('لا تتوفر بيانات تتبع أو خريطة ضغط'));
});

test('score direction is isolated in the brief report without a second SVG copy',()=>{const content=renderTacticalArticle(fixture()).content;assert.match(content,/<bdi dir="ltr">2 - 1<\/bdi>/);assert.doesNotMatch(content,/<svg/);});

test('Cloudflare adapter calls Workers AI REST endpoint, validates citations and uses default model',async()=>{const source={publisher:'Coaches’ Voice',type:'analysis',title:'Liverpool tactical review',url:'https://learning.coachesvoice.com/cv/liverpool-united/',body:'A full extracted source text. '.repeat(30),contentAvailable:true};const payload=sampleAnalysis({results:[source]});let requestBody,requestUrl,requestHeaders;const result=await analyzeMatchWithCloudflare(fixture(),{status:'ok',strategy:'Coaches Voice',results:[source]},{env:{CLOUDFLARE_API_TOKEN:'fake-secret',CLOUDFLARE_ACCOUNT_ID:'abc123'},fetchImpl:async(url,options)=>{requestUrl=String(url);requestBody=JSON.parse(options.body);requestHeaders=options.headers;return new Response(JSON.stringify({success:true,result:{response:JSON.stringify(payload)}}),{status:200});}});assert.equal(result.sections.length,3);assert.deepEqual(result.sections[0].source_urls,[source.url]);assert.equal(requestUrl,accountEndpoint('abc123',CF_DEFAULT_MODEL));assert.ok(requestUrl.includes('/ai/run/@cf/meta/llama-3.3-70b-instruct-fp8-fast'));assert.equal(requestBody.max_tokens,3600);assert.equal(requestBody.response_format.type,'json_schema');assert.equal(requestBody.response_format.json_schema.properties.sections.type,'array');assert.equal(requestHeaders.Authorization,'Bearer fake-secret');assert.ok(requestBody.messages[1].content.includes('نص خام مستخرج من الصفحة'));});

test('Cloudflare adapter refuses invalid account IDs, missing credentials and uncited extracted tactical sources',async()=>{assert.throws(()=>accountEndpoint('not valid','@cf/meta/llama-3.3-70b-instruct-fp8-fast'),e=>e.code==='CLOUDFLARE_ACCOUNT_ID_INVALID');await assert.rejects(analyzeMatchWithCloudflare(fixture(),{}, {env:{CLOUDFLARE_ACCOUNT_ID:'abc'}}),e=>e.code==='CLOUDFLARE_API_TOKEN_MISSING');const source={publisher:'Coaches Voice',type:'analysis',title:'Analysis',url:'https://example.org/a',body:'Long tactical text '.repeat(50),contentAvailable:true};await assert.rejects(analyzeMatchWithCloudflare(fixture(),{results:[source]},{env:{CLOUDFLARE_API_TOKEN:'fake',CLOUDFLARE_ACCOUNT_ID:'abc'},fetchImpl:async()=>new Response(JSON.stringify({success:true,result:{response:JSON.stringify(sampleAnalysis({results:[]}))}}),{status:200})}),e=>e.code==='CLOUDFLARE_SOURCE_NOT_USED');});

test('Cloudflare JSON Mode accepts native structured result objects as well as text responses',async()=>{const output=sampleAnalysis({results:[]});const result=await analyzeMatchWithCloudflare(fixture(),{results:[]},{env:{CLOUDFLARE_API_TOKEN:'fake',CLOUDFLARE_ACCOUNT_ID:'abc'},fetchImpl:async()=>new Response(JSON.stringify({success:true,result:{response:output}}),{status:200})});assert.equal(result.sections.length,3);assert.equal(result.thesis,output.thesis);});

test('Cloudflare retries one incomplete structured analysis with explicit completeness feedback',async()=>{let calls=0;const short=sampleAnalysis({results:[]});short.sections[0].body='نص قصير.';const complete=sampleAnalysis({results:[]});const result=await analyzeMatchWithCloudflare(fixture(),{results:[]},{env:{CLOUDFLARE_API_TOKEN:'fake',CLOUDFLARE_ACCOUNT_ID:'abc'},fetchImpl:async(_url,options)=>{calls++;const body=JSON.parse(options.body);if(calls===2)assert.ok(body.messages.at(-1).content.includes('120 حرفاً'));return new Response(JSON.stringify({success:true,result:{response:calls===1?short:complete}}),{status:200});}});assert.equal(calls,2);assert.equal(result.sections.length,3);});

test('rejects a historical same-score Athletic story, classifies current box scores as data and deduplicates query variants',async()=>{const m={date:'2026-11-22',home:'Liverpool',away:'Man Utd',home_score:4,away_score:0};const historical={title:'Why Jurgen Klopp used 32 Liverpool players in a 4-0 loss to Manchester United - The Athletic',url:'https://www.nytimes.com/athletic/3418427/2022/07/12/klopp-32-players-liverpool-manchester-united',published_date:'2022-07-12',raw_content:'Historical 2022 tactical story. '.repeat(60)};const box={title:'Liverpool vs Manchester United Box Score - November 22, 2026 - The Athletic',url:'https://www.nytimes.com/athletic/football/game/liverpool-vs-manchester-united/Ry3eORI0MlhYA0UD',raw_content:'Match statistics page. '.repeat(50)};const duplicate={...box,url:box.url+'?eafs_enabled=false'};const live={title:'Liverpool vs Manchester United Live Updates - The Athletic',url:'https://www.nytimes.com/athletic/live-blogs/liverpool-vs-manchester-united-live-updates/match123',published_date:'2026-11-22T20:00:00Z',raw_content:'Live coverage text. '.repeat(20)};const fetchImpl=async(_url,options)=>{const domains=JSON.parse(options.body).include_domains||[];return{ok:true,status:200,json:async()=>({results:domains.includes('theathletic.com')?[historical,box,duplicate,live]:[]})};};const r=await findMatchSpecificSources(m,{apiKey:'test',fetchImpl});assert.equal(r.results.length,2);assert.ok(!r.results.some(x=>x.url.includes('/2022/')));assert.equal(r.results.find(x=>/Box Score/.test(x.title)).type,'data');assert.equal(r.results.find(x=>/Live Updates/.test(x.title)).type,'media');assert.equal(new Set(r.results.map(x=>x.url)).size,2);});

test('article marks snippets as snippets and does not present them as tactical evidence',()=>{const source={publisher:'The Athletic',type:'analysis',title:'Match tactics excerpt',url:'https://www.nytimes.com/athletic/example',snippet:'Short excerpt only',body:'Short excerpt only',contentAvailable:false,matchBasis:'date'};const lookup={status:'ok',results:[source]};const ai=sampleAnalysis(lookup);const rendered=renderTacticalArticle(fixture(),{sourceLookup:lookup,tacticalAnalysis:ai}).content;assert.match(rendered,/KOROVA_QUICK_REPORT:rich-v2/);assert.doesNotMatch(rendered,/مقتطف\/بيانات وصفية|Short excerpt only/);assert.ok(!rendered.includes('مادة الاستدلال:'));assert.ok(!rendered.includes('(نص تحليلي مستخرج)</small>'));});

test('tactical analysis rejects numerically mislabelled shot statistics',async()=>{const payload=sampleAnalysis({results:[]});payload.sections[0].body='ليفربول سجل 28 تسديدة على المرمى في المباراة، وهذا يوضح تفوقه الكبير أمام خصمه بوضوح.';let calls=0;await assert.rejects(analyzeMatchWithCloudflare(fixture(),{results:[]},{env:{CLOUDFLARE_API_TOKEN:'fake',CLOUDFLARE_ACCOUNT_ID:'abc'},fetchImpl:async()=>{calls++;return new Response(JSON.stringify({success:true,result:{response:payload}}),{status:200});}}),e=>e.code==='CLOUDFLARE_NUMERIC_STAT_UNSAFE');assert.equal(calls,2);});

test('uses cautious deterministic analysis rather than unsupported AI when there is no full specialist text',async()=>{const n=network(fixture());const lookup={status:'ok',results:[{publisher:'The Athletic',type:'data',title:'Liverpool vs Manchester United box score',url:'https://www.nytimes.com/athletic/football/game/liverpool-vs-manchester-united/abc',snippet:'Box score excerpt',body:'Box score excerpt',contentAvailable:false,matchBasis:'date'}]};const r=await publishTacticalMatch({matchId:'5795521',env:ENV,fetchImpl:n.fetchImpl,findSourcesImpl:async()=>lookup});assert.equal(r.provider,'deterministic');assert.equal(r.model,'KOROVA TACTICS ENGINE');assert.ok(!n.calls.some(c=>String(c.url).includes('api.cloudflare.com/client/v4/accounts/')));const body=JSON.parse(n.calls.find(c=>c.options.method==='POST'&&c.url.includes('/blogs/')).options.body).content;assert.match(body,/KOROVA_QUICK_REPORT:rich-v2/);assert.doesNotMatch(body,/هذا تقرير إحصائي|مقتطف\/بيانات وصفية/);assert.ok(!body.includes('مادة الاستدلال:'));});

test('match reads retry transient 503 only up to three attempts', async () => {
 const waits=[];let calls=0;
 const recover=await readMatchWorker('https://worker.test/',async (_url,opts)=>{
  assert.ok(opts.signal);
  calls++;
  return calls===1 ? new Response('{}',{status:503,headers:{'Retry-After':'30'}}) : json({id:'ok'});
 },'MATCH_FETCH_FAILED',async ms=>waits.push(ms));
 assert.equal(recover.id,'ok');assert.equal(calls,2);assert.deepEqual(waits,[10000]);
 calls=0;
 await assert.rejects(readMatchWorker('https://worker.test/',async()=>{calls++;return new Response('{}',{status:503});},'MATCH_FETCH_FAILED',async()=>{}),{code:'MATCH_FETCH_FAILED'});
 assert.equal(calls,3);
 calls=0;
 await assert.rejects(readMatchWorker('https://worker.test/',async()=>{calls++;return new Response('{}',{status:404});},'MATCH_FETCH_FAILED',async()=>{}),{code:'MATCH_FETCH_FAILED'});
 assert.equal(calls,1);
});

test('automatic tactical batch reuses one OAuth exchange and one set of Blogger label lists',async()=>{
 const calls=[];
 const now=new Date('2026-11-23T20:00:00Z');
 const rows=['201','202','203'].map(id=>({...fixture(id),date:'2026-11-23',time:'2026-11-23T17:00'}));
 const fetchImpl=async(url,opts={})=>{
  const u=new URL(String(url));calls.push([u,opts]);
  if(u.searchParams.has('date'))return json({matches:rows});
  if(u.searchParams.get('type')==='details')return json({match:fixture(u.searchParams.get('matchId'))});
  if(u.hostname==='oauth2.googleapis.com')return json({access_token:'token'});
  if(u.searchParams.has('labels'))return json({items:[]});
  if(opts.method==='POST'){const i=calls.length;return json({id:`post-${i}`,url:`https://korovasa.blogspot.com/${i}`});}
  throw new Error(`Unexpected request ${u}`);
 };
 const result=await autoPublishFinishedMatches({env:{...ENV,KOROVA_MAJOR_ONLY:'0',KOROVA_PUBLISH_GAP_MS:'0'},now,limit:2,fetchImpl,findSourcesImpl:async()=>({status:'no_match_sources',results:[]})});
 assert.equal(result.ok,true);assert.equal(result.attempted,2);assert.equal(result.backlog,1);
 assert.equal(calls.filter(([u])=>u.hostname==='oauth2.googleapis.com').length,1);
 assert.equal(calls.filter(([u])=>u.searchParams.has('labels')).length,2);
 assert.equal(calls.filter(([u,o])=>u.hostname==='www.googleapis.com'&&o.method==='POST').length,2);
});

test('auto batch stops on Blogger authorization errors and reports unattempted matches',async()=>{
 let attempts=0;
 const row1=fixture('301'),row2=fixture('302');
 const fetchImpl=async(url,opts={})=>{
  const u=new URL(String(url));
  if(u.searchParams.has('date'))return json({matches:[row1,row2]});
  if(u.searchParams.has('matchId'))return json({match:u.searchParams.get('matchId')==='301'?row1:row2});
  if(u.hostname==='oauth2.googleapis.com')return json({access_token:'token'});
  if(u.searchParams.has('labels'))return json({items:[]});
  if(opts.method==='POST'){attempts++;return json({error:{message:'Forbidden'}},403);}
  throw new Error(`Unexpected request ${u}`);
 };
 const result=await autoPublishFinishedMatches({env:{...ENV,KOROVA_MAJOR_ONLY:'0',KOROVA_PUBLISH_GAP_MS:'0'},now:new Date('2026-11-23T12:00Z'),fetchImpl,findSourcesImpl:async()=>({status:'no_match_sources',results:[]})});
 assert.equal(result.ok,false);assert.equal(result.attempted,1);assert.equal(result.backlog,1);assert.equal(attempts,1);
 assert.equal(result.stopped,'blogger_http_403');
});


test('pitch suppresses incomplete or invalid formations instead of assuming 4-3-3',()=>{
 const incomplete=fixture();assert.doesNotMatch(pitchSvg(incomplete),/<svg|data-player=/);
 const m=fixture();for(const side of ['home','away'])while(m.lineups[`${side}_team`].starting_lineups.length<11){const rows=m.lineups[`${side}_team`].starting_lineups;rows.push({player:`${side} ${rows.length}`});}
 m.home_formation='4-3-3';m.away_formation='3-3-3';const svg=pitchSvg(m);assert.match(svg,/<svg/);assert.equal([...svg.matchAll(/data-side="home"/g)].length,11);assert.doesNotMatch(svg,/data-side="away"/);assert.match(svg,/تشكيل موثّق غير مكتمل/);
});
test('numeric match source link identifies exact match; arbitrary ID not added to Worker URL',()=>{
 assert.match(renderTacticalArticle(fixture()).content,/type=details&amp;matchId=5795521/);
 assert.doesNotMatch(renderTacticalArticle(fixture('other')).content,/type=details&amp;matchId=/);
});


test('quick report shows scorers once, keeps important events under the guard, and removes generic references only there',()=>{
 const m=fixture();m.home_form=['W','D','L'];m.statistics=[row('Total shots',19,7),row('Expected goals (xG)',0.7,1.1)];
 m.goalscorers=[{time:'10',home_scorer:'هداف فريد',score:'1 - 0'},{time:'22',away_scorer:'هداف الضيف',score:'1 - 1'},{time:'76',home_scorer:'هداف آخر',score:'2 - 1'}];
 m.cards=[{time:'34',away_fault:'مدافع مطرود',card:'ريد كارد'}];
 m.var_events=[{time:'52',kind:'missed_pen',player:'مسدد الجزاء',info:'ركلة جزاء ضائعة',team:'home'}];
 const rendered=renderTacticalArticle(m);const body=rendered.content;
 assert.ok(body.includes('هداف فريد'));
 assert.doesNotMatch(body,/مراجع منهجية|السياق الزمني|في آخر 3 نتائج/);
 assert.match(body,/إجمالي التسديدات/);
 assert.match(body,/مسدد الجزاء/);
 assert.match(body,/طُرد مدافع مطرود/);
 assert.match(body,/type=details&amp;matchId=5795521/);
 assert.equal(verifyMatchArticle({match:m,html:body}).ok,true);
});

test('quick report does not derive an xG comparison when either side has missing metrics',()=>{
 const m=fixture();m.statistics=[row('Total shots',19,7),row('Expected goals (xG)','—',1.1)];
 assert.doesNotMatch(renderTacticalArticle(m).content,/ما الذي تبرزه الأرقام/);
});

test('blocks a country mistranslated as a domestic club, while allowing a national fixture and Monaco',async()=>{
  const {fixtureIdentityIssue}=await import('./korova-fixture-identity.mjs');
  assert.equal(fixtureIdentityIssue({id:'12',home:'مصر',away:'رين',league_name:'🇫🇷 الدوري الفرنسي'},'12'),'COUNTRY_IN_CLUB_COMPETITION');
  assert.equal(fixtureIdentityIssue({id:'12',home:'مصر',away:'زامبيا',league_name:'كأس أمم إفريقيا'},'12'),'');
  assert.equal(fixtureIdentityIssue({id:'12',home:'موناكو',away:'رين',league_name:'Ligue 1'},'12'),'');
  assert.equal(fixtureIdentityIssue({id:'13'},'12'),'MATCH_ID_MISMATCH');
});

test('reviewed route cutover preserves an old tactical article but still allows a separate quick report',async()=>{
  const old={id:'old',labels:['تحليل-تكتيكي'],content:'<!-- korova-match:5795521 -->'};
  for(const existing of [[old],[]]){
    const n=network(fixture(),existing);
    const r=await publishTacticalMatch({matchId:'5795521',env:{...ENV,KOROVA_TACTICAL_REVIEW_REQUIRED:'1'},fetchImpl:n.fetchImpl,analyzeImpl:fakeAnalyze});
    assert.equal(r.published,!existing.length);assert.equal(r.updated,false);
    if(existing.length){assert.equal(r.reason,'REVIEWED_TACTICAL_PATH_ONLY');assert.ok(!n.calls.some(c=>c.options.method==='PUT'));}
    else assert.deepEqual(r.labels,['تقرير-مباراة']);
  }
});

test('rich report keeps factual metrics, goals table, cards and passes the match guard',()=>{
 const m=fixture();m.goalscorers=[{time:'12',home_scorer:'هداف الأزرق'},{time:'52',home_scorer:'هداف الأزرق'},{time:'68',away_scorer:'هداف الذهبي'}];m.cards=[{time:'44',away_fault:'لاعب منْذر',card:'Yellow Card'}];
 const {content}=renderTacticalArticle(m);
 assert.match(content,/KOROVA_QUICK_REPORT:rich-v2/);
 assert.match(content,/هداف الأزرق/);
 assert.match(content,/لاعب منْذر/);
 assert.match(content,/الاستحواذ|إحصائيات/);
 assert.match(content,/12(?:&#39;|')/);
 const report=verifyMatchArticle({match:m,html:content,profile:'quick-brief'});
 assert.equal(report.ok,true);assert.equal(report.warnings,0);
 assert.equal(verifyMatchArticle({match:m,html:content.replace(/هداف الذهبي/g,'لاعب آخر'),profile:'quick-brief'}).ok,false);
});
test('quick report distinguishes confirmed and missed penalties under a compact guard',()=>{
 const m=fixture();m.var_events=[{kind:'review',info:'ركلة جزاء محتسبة',player:'مهاجم الأزرق'},{kind:'missed_pen',player:'مسدد آخر'}];
 const {content}=renderTacticalArticle(m);
 assert.match(content,/مراجعة تقنية الفيديو لركلة جزاء — مهاجم الأزرق/);assert.match(content,/ركلة جزاء ضائعة — مسدد آخر/);
 assert.doesNotMatch(content,/ركلة جزاء ضائعة — مهاجم الأزرق/);
 assert.equal(verifyMatchArticle({match:m,html:content,profile:'quick-brief'}).ok,true);
 assert.equal(verifyMatchArticle({match:m,html:content.replace('ركلة جزاء ضائعة — مسدد آخر','مسدد آخر'),profile:'quick-brief'}).ok,false);
});
test('goalless draw stays compact and a recorded shootout is separate from the match score',()=>{
 const m=fixture();m.home_score=0;m.away_score=0;m.goalscorers=[];
 assert.doesNotMatch(renderTacticalArticle(m).content,/الأهداف:|غير متاحة في السجل/);
 m.penalty_score='8 - 7';const r=renderTacticalArticle(m);
 assert.match(r.content,/حسم الفريق الأزرق المواجهة بركلات الترجيح/);assert.match(r.content,/8 - 7/);assert.match(r.title,/0 - 0/);
});

test('quick report narrates a comeback only with a complete consistent timeline',()=>{
 const m=fixture();m.goalscorers=[{time:'90 + 12',home_scorer:'لاعب الحسم',score:'2 - 1'},
  {time:'27',away_scorer:'لاعب الضيف',score:'0 - 1'},{time:'90 + 5',home_scorer:'لاعب التعادل',score:'1 - 1'}];
 const article=()=>renderTacticalArticle(m).content;
 assert.match(article(),/تقدّم الفريق الذهبي، لكن الفريق الأزرق أدرك التعادل ثم سجّل هدف الحسم في الوقت بدل الضائع/);
 m.goalscorers[2].score='0 - 2';assert.doesNotMatch(article(),/هدف الحسم|الوقت بدل الضائع/);
 assert.match(article(),/2 - 1/);
});

test('quick report distinguishes goalless final, equalizer and shootout without printing stats',()=>{
 const m={...fixture(),home_score:0,away_score:0,goalscorers:[]};
 assert.match(renderTacticalArticle(m).content,/انتهى اللقاء دون أهداف/);
 m.penalty_score='3 - 4'; const body=renderTacticalArticle(m).content;
 assert.match(body,/حسم الفريق الذهبي المواجهة بركلات الترجيح/);
 assert.doesNotMatch(body,/انتهى اللقاء دون أهداف/);
 delete m.penalty_score;m.home_score=1;m.away_score=1;
 m.goalscorers=[{time:'1',home_scorer:'لاعب المضيف',score:'1 - 0'},{time:'88',away_scorer:'لاعب الضيف',score:'1 - 1'}];
 assert.match(renderTacticalArticle(m).content,/سجّل الفريق الذهبي هدف التعادل في الدقائق الأخيرة/);
});

test('quick report lists only trusted matched pages, deduping URLs not publishers',()=>{
 const match=fixture(),result=(url,matchBasis='date')=>({url,matchBasis,publisher:'The Guardian',type:'media'});
 const target='https://www.theguardian.com/football/exact-match';
 const other='https://www.theguardian.com/football/another-match-page';
 const sourceLookup={results:[result('https://www.theguardian.com/'),result('https://example.org/exact-match'),result('https://user@www.theguardian.com/sports/bad'),result('https://www.theguardian.com/other-year','undated'),result(target),result(target+'#duplicate'),result(other,'publication-date')]};
 const html=renderTacticalArticle(match,{sourceLookup}).content;
 assert.match(html,/مواد مرتبطة بالمواجهة/);
 assert.equal(html.split(`href="${target}"`).length,2);
 assert.ok(html.includes(other));
 assert.doesNotMatch(html,/href="https:\/\/www\.theguardian\.com\/"|example\.org|user@|other-year|duplicate/);
 assert.match(html,/مصدر بيانات المباراة: <b>FotMob<\/b> عبر KOROVA Worker/);
});

test('the closing reply gets its own sentence, without calling it a comeback',()=>{
 const m=fixture();m.home_score=3;m.away_score=2;
 m.goalscorers=['1 - 0','2 - 0','3 - 0','3 - 1','3 - 2'].map((score,i)=>({score,time:['2','21','63','90 + 5','90 + 12'][i],...(i<3?{home_scorer:`مسجل ${'أبج'[i]}`}:{away_scorer:'لاعب الضيف'})}));
 const {content}=renderTacticalArticle(m);
 assert.match(content,/الفريق الأزرق بنى تقدّمًا مريحًا، ثم قلّص الفريق الذهبي الفارق في الوقت بدل الضائع من دون أن يدرك التعادل/);
 assert.match(content,/سجّل <b>لاعب الضيف<\/b> هدفَي <b>الفريق الذهبي<\/b> في الوقت بدل الضائع/);
 assert.ok(content.includes('لاعب الضيف'));
 assert.equal(verifyMatchArticle({match:m,html:content}).ok,true);
});

test('a one-goal report credits the scorer in the narrative and keeps the penalty minute in the goal log',()=>{
 const m={...fixture(),home_score:0,away_score:1,goalscorers:[{time:'89',away_scorer:'مسدد الفوز',score:'0 - 1',penalty:true}]};
 const {content}=renderTacticalArticle(m);
 assert.match(content,/حسم الفريق الذهبي اللقاء أمام الفريق الأزرق بهدف مسدد الفوز من ركلة جزاء في الدقائق الأخيرة/);
 assert.ok(content.includes('مسدد الفوز'));
 assert.match(content,/89(?:&#39;|')/);
 assert.equal(verifyMatchArticle({match:m,html:content}).ok,true);
});

test('mixed leads in a scoring draw are not attributed to a single team',()=>{
 const m={...fixture(),home_score:2,away_score:2,goalscorers:[{time:'12',home_scorer:'مهاجم الأزرق',score:'1 - 0'},{time:'15',away_scorer:'مهاجم الذهبي',score:'1 - 1'},{time:'60',away_scorer:'مهاجم الذهبي',score:'1 - 2'},{time:'89',home_scorer:'مهاجم الأزرق',score:'2 - 2'}]};
 const {content}=renderTacticalArticle(m);
 assert.match(content,/تبادل الفريق الأزرق والفريق الذهبي التقدّم، وأدرك الفريق الأزرق التعادل في الدقائق الأخيرة/);
});

test('a card is described as preceding the first goal only when the clock confirms it',()=>{
 const m={...fixture(),home_score:1,away_score:0,goalscorers:[{time:'45 + 2',home_scorer:'مهاجم الأزرق',score:'1 - 0'}],cards:[{time:'45 + 1',card:'red card',away_fault:'مدافع الضيف'}]};
 const report=()=>renderTacticalArticle(m).content;
 assert.match(report(),/طُرد مدافع الضيف من الفريق الذهبي قبل افتتاح التسجيل/);
 m.cards[0].time='45 + 3';assert.doesNotMatch(report(),/قبل افتتاح التسجيل/);
});

test('news-length match rendering uses readable periods, named assists, and a decisive change',()=>{
 const m=fixture();
 m.goalscorers=[{time:'12',home_scorer:'هداف الأزرق',home_assist:'صانع البداية',score:'1 - 0'},
  {time:'65',away_scorer:'هداف الذهبي',away_assist:'صانع الرد',score:'1 - 1'},
  {time:'88',home_scorer:'حاسم الأزرق',home_assist:'بديل صنع الحسم',score:'2 - 1'}];
 m.substitutions=[{time:'70',team:m.home,player_in:'بديل صنع الحسم',player_out:'جناح الأزرق'}];
 const {content}=renderTacticalArticle(m);
 assert.match(content,/قبل الاستراحة/);
 assert.match(content,/بعد الاستراحة/);
 const plain=content.replace(/<[^>]+>/g,' ');
 assert.match(plain,/افتتح\s+هداف الأزرق\s+التسجيل لصالح\s+الفريق الأزرق\s+(?:بصناعة|بعد تمريرة من)\s+صانع البداية/);
 assert.match(plain,/أعاد\s+هداف الذهبي\s+الفريق الذهبي\s+إلى التعادل\s+(?:بصناعة|بعد تمريرة من)\s+صانع الرد/);
 assert.match(content,/دخل بديل صنع الحسم مكان جناح الأزرق مع الفريق الأزرق، ثم صنع الهدف الذي سجّله حاسم الأزرق/);
 assert.match(content,/مجريات المباراة والأهداف/);
 assert.match(content,/الاستحواذ/);
 assert.equal(verifyMatchArticle({match:m,html:content}).ok,true);
 m.substitutions[0].time='89';
 assert.doesNotMatch(renderTacticalArticle(m).content,/دخل بديل صنع الحسم/);
});

test('richer report links a shot to the same player, team and event clock and rejects unrelated history',()=>{
 const m=fixture();m.home_team_key='17';m.away_team_key='18';m.goalscorers=[{time:'12',home_scorer:'مهاجم الأزرق',score:'1 - 0'},
  {time:'65',away_scorer:'مهاجم الذهبي',score:'1 - 1'},{time:'88',home_scorer:'مهاجم الأزرق',score:'2 - 1'}];
 m.potm={id:123,teamId:17,name:{fullName:'مهاجم الأزرق'},shotmap:[{playerId:123,teamId:17,playerName:'مهاجم الأزرق',min:12,isOwnGoal:false,eventType:'Goal',shotType:'Header',isFromInsideBox:true}]};
 m.h2h=[{d:'2026-11-20',hid:'18',aid:'41',lg:m.league_name,s:'1 - 0'},
  {d:'2026-10-11',hid:'18',aid:'17',lg:m.league_name,s:'1 - 0'}];
 const html=()=>renderTacticalArticle(m).content;
 assert.match(html(),/بضربة رأس من داخل المنطقة/);
 assert.match(html(),/في اللقاء السابق بين الفريقين في المسابقة نفسها، فاز الفريق الذهبي/);
 m.potm.shotmap[0].teamId=18;m.h2h[1].lg='مسابقة أخرى';
 assert.doesNotMatch(html(),/بضربة رأس|في اللقاء السابق/);
});

test('an overturned penalty is not expanded into a disallowed goal',()=>{
 const m=fixture();m.var_events=[{kind:'var',event:'penalty cancelled',player:'لاعب الضيف',time:'62'}];
 const {content}=renderTacticalArticle(m);
 assert.match(content,/إلغاء قرار ركلة جزاء بعد مراجعة تقنية الفيديو — لاعب الضيف في الشوط الثاني/);
 assert.doesNotMatch(content,/إلغاء هدف/);
 assert.equal(verifyMatchArticle({match:m,html:content}).ok,true);
});

test('rich-v2 renders scorecard, logos, pitch SVG for full XI, stats, subs and avoids repetitive verbs',()=>{
 const m=fixture('401938085');
 m.source='espn';m.league_key='138';m.league_name='كأس ملك إسبانيا';m.round='دور الـ32';
 m.home_logo='https://a.espncdn.com/i/teamlogos/soccer/500/1.png';
 m.away_logo='https://a.espncdn.com/i/teamlogos/soccer/500/2.png';
 m.home_score=0;m.away_score=3;m.halftime='0 - 1';
 m.home_formation='4-4-2';m.away_formation='4-1-3-2';
 m.goalscorers=[
  {time:'22',away_scorer:'اللاعب أ',away_assist:'صانع أ',score:'0 - 1'},
  {time:'61',away_scorer:'اللاعب ب',score:'0 - 2'},
  {time:'84',away_scorer:'اللاعب ج',score:'0 - 3'},
 ];
 m.substitutes=[{time:'65',away_scorer:{in:'بديل ضيف',out:'أساسي ضيف'}}];
 for(const side of ['home','away']){
  const rows=m.lineups[`${side}_team`].starting_lineups=[];
  for(let i=1;i<=11;i++)rows.push({player:`${side} p${i}`,player_number:i,rating:7});
 }
 const r=renderTacticalArticle(m);
 assert.match(r.content,/KOROVA_QUICK_REPORT:rich-v2/);
 assert.match(r.content,/a\.espncdn\.com\/i\/teamlogos\/soccer\/500\/1\.png/);
 assert.match(r.content,/<svg[\s\S]*data-side="home"/);
 assert.match(r.content,/مجريات المباراة والأهداف/);
 assert.match(r.content,/إحصائيات المباراة/);
 assert.match(r.content,/التشكيلة الأساسية/);
 assert.match(r.content,/بديل ضيف/);
 assert.match(r.content,/أساسي ضيف/);
 assert.match(r.content,/0 - 1.*0 - 2.*0 - 3/s);
 assert.ok((r.content.match(/وسّع/g)||[]).length<=1);
 assert.equal(verifyMatchArticle({match:m,html:r.content}).ok,true);
});

test('auto-publisher major-only filter skips minor cups and empty matches, and prioritizes upgrading brief-v1 posts',async()=>{
 const {isMajorCompetition,hasRichMatchData}=await import('./korova-tactics-publish.mjs');
 assert.equal(isMajorCompetition({league_key:'536',league_name:'الدوري السعودي'}),true);
 assert.equal(isMajorCompetition({league_key:'186',league_name:'كأس البرتغال'}),false);
 assert.equal(hasRichMatchData(fixture()),true);
 assert.equal(hasRichMatchData({statistics:[],lineups:{home_team:{starting_lineups:[]},away_team:{starting_lineups:[]}}}),false);
 const oldBrief={id:'post-500',url:'https://korovasa.blogspot.com/500',labels:['تقرير-مباراة'],content:'<!-- KOROVA_TACTICS_ENGINE:v1 --><!-- korova-match:500 --><!-- KOROVA_QUICK_REPORT:brief-v1 -->short'};
 const doneRich={id:'post-501',url:'https://korovasa.blogspot.com/501',labels:['تقرير-مباراة'],content:'<!-- KOROVA_TACTICS_ENGINE:v1 --><!-- korova-match:501 --><!-- KOROVA_QUICK_REPORT:rich-v2 -->rich'};
 const methods=[];
 const mk=(id,lk,rich=true)=>{const x=fixture(id);x.league_key=lk;x.date='2026-12-17';if(!rich){x.statistics=[];x.lineups={home_team:{starting_lineups:[]},away_team:{starting_lineups:[]}};}return x;};
 const rows=[mk('500','536',true),mk('501','536',true),mk('502','186',true),mk('503','138',false),mk('504','138',true)];
 const fetchImpl=async(url,opts={})=>{
  const u=new URL(String(url));
  if(u.searchParams.has('date'))return json({matches:u.searchParams.get('date')==='2026-12-17'?rows:[]});
  if(u.searchParams.has('matchId'))return json({match:rows.find(r=>r.id===u.searchParams.get('matchId'))});
  if(u.hostname==='oauth2.googleapis.com')return json({access_token:'token'});
  if(u.searchParams.has('labels'))return json({items:[oldBrief,doneRich]});
  if(opts.method==='PUT'||opts.method==='POST'){const seg=u.pathname.replace(/\/+$/,'').split('/').pop();methods.push(`${opts.method}:${seg}`);return json({id:'post-new',url:'https://korovasa.blogspot.com/new'});}
  throw new Error('Unexpected '+u);
 };
 const res=await autoPublishFinishedMatches({env:{...ENV,KOROVA_PUBLISH_GAP_MS:'0',KOROVA_MAJOR_ONLY:'1'},now:new Date('2026-12-17T20:00:00Z'),fetchImpl,findSourcesImpl:async()=>({status:'no_match_sources',results:[]})});
 assert.equal(res.ok,true);
 assert.equal(res.filteredOut,1);
 assert.equal(res.skipped,1);
 assert.equal(res.results.find(r=>r.matchId==='503')?.reason,'SKIPPED_LOW_DATA');
 assert.deepEqual(methods,['PUT:post-500','POST:posts']);
});

test('upgrade scan upgrades brief-v1 to rich-v2, skips rich-v2, and skips unavailable legacy details cleanly',async()=>{
 const posts=[
  {id:'p1',labels:['تقرير-مباراة'],content:'<!-- KOROVA_TACTICS_ENGINE:v1 --><!-- korova-match:601 --><!-- KOROVA_QUICK_REPORT:brief-v1 -->old'},
  {id:'p2',labels:['تقرير-مباراة'],content:'<!-- KOROVA_TACTICS_ENGINE:v1 --><!-- korova-match:602 --><!-- KOROVA_QUICK_REPORT:rich-v2 -->new'},
  {id:'p3',labels:['تقرير-مباراة'],content:'<!-- KOROVA_TACTICS_ENGINE:v1 --><!-- korova-match:603 --><!-- KOROVA_QUICK_REPORT:brief-v1 -->missing'},
 ];
 const puts=[];
 const fetchImpl=async(url,opts={})=>{
  const u=new URL(String(url));
  if(u.hostname==='oauth2.googleapis.com')return json({access_token:'token'});
  if(u.searchParams.has('labels'))return json({items:posts});
  if(u.searchParams.get('matchId')==='601')return json({match:fixture('601')});
  if(u.searchParams.get('matchId')==='603')return json({error:'not found'},404);
  if(opts.method==='PUT'){puts.push(u.pathname.split('/').pop());return json({id:'p1',url:'https://korovasa.blogspot.com/p1'});}
  throw new Error('Unexpected '+u);
 };
 const res=await upgradeExistingTacticalPosts({env:{...ENV,KOROVA_PUBLISH_GAP_MS:'0'},fetchImpl,limit:10,findSourcesImpl:async()=>({status:'no_match_sources',results:[]})});
 assert.equal(res.ok,true);
 assert.equal(res.eligible,2);
 assert.deepEqual(puts,['p1']);
 assert.equal(res.results.find(r=>r.matchId==='603')?.reason,'DETAILS_UNAVAILABLE');
});
