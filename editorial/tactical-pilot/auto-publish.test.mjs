import test from 'node:test';
import assert from 'node:assert/strict';
import { autoPublish, autoPublishNightly, interleaveTacticalFixtures } from './auto-publish.mjs';
import { claimTacticalDay } from './auto-night-claim.mjs';
import { findMatchSpecificSources } from '../../korova-tactics-sources.mjs';
import { teamCoverageIssue } from './auto-evidence.mjs';
import { endingIssue, matchEffects } from './auto-ending.mjs';
import { renderAutomaticTactical } from './auto-render.mjs';
import { verifyMatchArticle } from '../../korova-match-guard.mjs';

const day='2026-12-02', now=Date.parse(`${day}T22:25:00+01:00`);
const fixture={id:'5795543',date:day,time:`${day}T20:00`,home:'نيوكاسل يونايتد',away:'مانشستر يونايتد',league_name:'الدوري الإنجليزي الممتاز',home_score:0,away_score:0,status:'finished',status_text:'FT',goalscorers:[],statistics:[]};
const listing={...fixture,status_text:'FT awarded'}; // Worker list conversion; details must independently say FT.
const url='https://www.coachesvoice.com/cv/example-fixture/';
const quotes=['the midfield stepped up when the first press was bypassed','the winger covered the wide lane behind the advancing full back','the back line dropped when the opponent played beyond the first wave'];
const source={url,type:'analysis',publisher:'Coaches’ Voice',contentAvailable:true,matchBasis:'date',body:quotes.join('. ')+ ' '.repeat(850)};
const article={axis:'press',title_angle:'إغلاق مسار التمريرة الأولى عند خروج الخصم',thesis:'تربط القراءة بين توجيه التمريرة الأولى وموقع لاعب الوسط خلف المهاجم عند فقدان المبادرة، من دون تعميم السلوك المرصود على المباراة كاملة.',limitations:['النص يصف حالات محددة ولا يقدم قياسا زمنيا متصلا لكل مراحل المواجهة.'],sections:quotes.map((evidence_quote,i)=>({side:['home','away','interaction'][i],heading:['مسار التمريرة الأولى','ما وراء الجناح','حدود التقدم'][i],body:[
 'يعرض المصدر حالة تقدم لاعب وسط نيوكاسل يونايتد بعد تجاوز خط الضغط الأول. الفكرة هنا ليست عدد الضغوط، بل المساحة التي أصبحت متاحة أمام مستقبل التمريرة بعد تحرك خط الوسط.',
 'مع مانشستر يونايتد، يصف النص عودة الجناح لتغطية الجهة خلف الظهير المتقدم. يغير ذلك موقع التمريرة التالية المتاحة، لكنه لا يكفي لوصف النظام الدفاعي خلال المواجهة كلها.',
 'يذكر النص تراجع خط الدفاع عندما تجاوز الخصم الموجة الأولى. يحد ذلك من تعميم فرضية التقدم، إذ توضح هذه الحالة أن الاستجابة ارتبطت أيضا بمسار خروج الكرة.'
 ][i],source_urls:[url],evidence_quote}))};
article.ending={
 takeaway:{text:'فتحت التمريرة الأولى نافذة للتقدم، لكن تراجع الخط الخلفي في المثال الآخر يوضح أن فتح تلك النافذة لم يكن متاحًا بالطريقة نفسها في كل مرة.',section:3},
 home:{text:'استفاد الفريق المضيف من تقدم لاعب الوسط في المثال الأول، لكنه احتاج إلى مراعاة الفراغ خلفه حين تجاوز المنافس خط الضغط.',section:1},
 away:{text:'أتاح تراجع الجناح للفريق الضيف إغلاق الممر خلف الظهير في المثال الموثق، من دون أن يعني ذلك أنه استعاد التحكم في كل الفترات.',section:2}
};
const creds={GOOGLE_CLIENT_ID:'id',GOOGLE_CLIENT_SECRET:'testsecret',GOOGLE_REFRESH_TOKEN:'refresh'};
const publicURL='https://korovasa.blogspot.com/2026/12/test.html';
const obj=x=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
function rig({rows=[listing],details=fixture,posts=[],analysis=article,src=[source],uncertain=false,badRead=false,lateList,claim,clock=()=>now,env=creds}={}){
 const calls=[];let payload,lists=0;
 const fetchImpl=async(input,init={})=>{
  const u=new URL(input),method=init.method??'GET';calls.push({u,method});
  if(u.hostname==='api.korova.dpdns.org')return u.searchParams.get('type')==='matches'?obj({success:true,date:day,matches:rows}):obj({success:true,match:details});
  if(u.hostname==='oauth2.googleapis.com')return obj({access_token:'testaccess'});
  if(u.href===publicURL)return new Response('public');
  if(u.pathname.endsWith('/posts/123'))return obj({...payload,id:'123',url:publicURL,status:badRead?'DRAFT':'LIVE'});
  if(u.pathname.endsWith('/posts')&&method==='GET'){
   assert.deepEqual(u.searchParams.getAll('status'),['LIVE','DRAFT','SCHEDULED']);
   lists++;return obj({kind:'blogger#postList',items:lists>1&&lateList?lateList:posts});
  }
  assert.equal(method,'POST');assert.equal(u.searchParams.get('isDraft'),'false');payload=JSON.parse(init.body);
  if(uncertain)throw new Error('socket closed after request');return obj({id:'123'});
 };
 const opts={env,clock,fetchImpl,claim,lookup:async()=>({results:src}),analyze:async(...args)=>{assert.equal(args[2].automatic,true);return structuredClone(analysis);}};
 return {run:mode=>autoPublish({...opts,mode}),calls,payload:()=>payload,writes:()=>calls.filter(x=>x.method==='POST'&&x.u.hostname==='www.googleapis.com').length};
}
test('manual preview has no Google requests; renders a match-specific tactical article',async()=>{
 const r=rig();assert.equal((await r.run('preview')).reason,'PREVIEW_READY');assert.equal(r.calls.length,2);
});
test('apply uses the real renderer and fact guard, posts one, then verifies LIVE and public HTTP',async()=>{
 const r=rig();const out=await r.run('apply');assert.equal(out.published,true,JSON.stringify(out));assert.equal(out.url,publicURL);assert.equal(r.writes(),1);
 assert.match(r.payload().content,/KOROVA_TACTICAL_AUTOMATIC:v1; axis:press/);assert.match(r.payload().content,/الدليل:/);assert.match(r.payload().content,/KOROVA_TACTICAL_LAYOUT:reference-v1/);
 assert.equal(r.payload().title,`${fixture.home} × ${fixture.away} | ${article.title_angle}`);
});
test('old fixture or live match is not read or written',async()=>{
 const r=rig({rows:[{...listing,date:'2026-12-01'},{...listing,status:'live'}]});assert.equal((await r.run('apply')).reason,'NO_SAME_DAY_FINALS');assert.equal(r.calls.length,1);
});
test('details adjudication, future kickoff and scoreboard inconsistency do not publish',async()=>{
 for(const details of [{...fixture,status_text:'FT awarded'},{...fixture,time:`${day}T23:50`},{...fixture,home_score:1}]){
  const r=rig({details});assert.equal((await r.run('apply')).errors[0].code,'FIXTURE_FACTS_MISMATCH');assert.equal(r.writes(),0);
 }
});
test('write cutoff is Algeria midnight, including a clock change after the audit',async()=>{
 const r=rig({clock:(()=>{let n=0;return()=>++n<4?now:Date.parse(`${day}T23:59:15+01:00`);})()});
 assert.equal((await r.run('apply')).reason,'MATCH_DAY_EXPIRED_BEFORE_WRITE');assert.equal(r.writes(),0);
});
test('generic snippets, uncertified passages and reused passages stop before write',async()=>{
 const missing=rig({src:[{...source,contentAvailable:false}]});assert.equal((await missing.run('apply')).errors[0].code,'NO_EXACT_TACTICAL_SOURCE');
 for(const [quote,code] of [['this press text does not appear anywhere','PASSAGE_NOT_VERIFIED'],[quotes[0],'REUSED_PASSAGE']]){
  const a=structuredClone(article);a.sections[2].evidence_quote=quote;const r=rig({analysis:a});assert.equal((await r.run('apply')).errors[0].code,code);assert.equal(r.writes(),0);
 }
});
test('live, scheduled, and draft duplicate markers block; late inserts block too',async()=>{
 const post={id:'11',title:'existing',content:'<!-- korova-match:5795543 -->'};
 for(const status of ['DRAFT','LIVE','SCHEDULED']){const r=rig({posts:[{...post,status}]});assert.equal((await r.run('apply')).reason,'ALREADY_PUBLISHED');assert.equal(r.writes(),0);}
 const r=rig({lateList:[{...post,status:'DRAFT'}]});assert.equal((await r.run('apply')).errors[0].code,'TACTICAL_POST_EXISTS');assert.equal(r.writes(),0);
});
test('same mechanism across different games is blocked even with a changed headline',async()=>{
 const r=rig({posts:[{id:'11',title:'عنوان مختلف لمواجهة أخرى',content:'<!-- KOROVA_TACTICAL_AUTOMATIC:v1; axis:press; -->',status:'LIVE'}]});
 assert.equal((await r.run('apply')).errors[0].code,'RECENT_SAME_ANGLE');assert.equal(r.writes(),0);
});
test('ambiguous POST is not retried or followed by another create',async()=>{
 const r=rig({uncertain:true});assert.equal((await r.run('apply')).reason,'WRITE_SENT_UNCONFIRMED');assert.equal(r.writes(),1);
});
test('a readback that is not LIVE is not success',async()=>{
 const r=rig({badRead:true});assert.equal((await r.run('apply')).reason,'WRITE_SENT_UNCONFIRMED');assert.equal(r.writes(),1);
});
test('paused auto does not access any external service',async()=>{
 const r=rig({env:{...creds,KOROVA_TACTICAL_AUTO_PAUSE:'1'}});assert.equal((await r.run('apply')).reason,'PAUSED');assert.equal(r.calls.length,0);
});
test('distinct tactical layout leads with thesis, then evidence sections, then optional match log',()=>{
 const {content}=renderAutomaticTactical(fixture,{sourceLookup:{results:[source]},tacticalAnalysis:article});
 assert.match(content,/KOROVA_TACTICAL_LAYOUT:reference-v1/);
 assert.match(content,/class="ktn-news ktn-tactical-article"/);
 assert.match(content,/<svg font-family="'Cairo',Tahoma,Arial,sans-serif"/);
 assert.match(content,/ktn-tactical-article[^>]+font-family:'Cairo',Tahoma,Arial,sans-serif/);
 assert.equal((content.match(/<svg/g)||[]).length,1,'Do not invent a formation board when no valid lineup exists');
 assert.ok(content.indexOf('الفكرة التكتيكية')<content.indexOf(article.sections[0].heading));
 assert.ok(content.indexOf(article.sections[2].heading)<content.indexOf('حدود القراءة'));
 assert.equal((content.match(/الدليل:/g)??[]).length,3);
 assert.doesNotMatch(content,/<(?:table)|ktn-match-report|ماذا تقول الأرقام/);
});
test('tactical layout keeps required incidents without pulling a stats-heavy renderer',()=>{
 const game={...fixture,home_score:1,goalscorers:[{home_scorer:'محمد نور',time:'23'}],cards:[{away_fault:'يوسف علي',time:'74',card:'red card'}],var_events:[{home_scorer:'سليم عمر',time:'8',kind:'missed_pen',info:'ركلة جزاء ضائعة'},{away_scorer:'عثمان كريم',time:'79',kind:'offside',info:'offside'}]};
 const {content}=renderAutomaticTactical(game,{sourceLookup:{results:[source]},tacticalAnalysis:article});
 const fail=verifyMatchArticle({match:game,html:content}).checks.filter(c=>c.severity==='fail'&&!c.pass);
 assert.deepEqual(fail,[]);
 assert.match(content,/القرارات المسجّلة في المباراة/);
});
test('tactical layout escapes editorial HTML and rejects unsafe citation schemes',()=>{
 const a=structuredClone(article);a.sections[0].heading='<img src=x onerror=alert(1)>';
 const rendered=renderAutomaticTactical(fixture,{sourceLookup:{results:[source]},tacticalAnalysis:a});
 assert.doesNotMatch(rendered.content,/<img/);assert.match(rendered.content,/&lt;img/);
 const bad='javascript:alert(1)';a.sections[0].source_urls=[bad];
 assert.throws(()=>renderAutomaticTactical(fixture,{sourceLookup:{results:[source,{...source,url:bad}]},tacticalAnalysis:a}),/Missing tactical citation/);
});
test('summary and team effects are source-linked, distinct and visually at the end',()=>{
 const {content}=renderAutomaticTactical(fixture,{sourceLookup:{results:[source]},tacticalAnalysis:article});
 assert.ok(content.indexOf('خلاصة المباراة وأثرها')>content.indexOf('حدود القراءة'));
 assert.ok(content.includes(article.ending.home.text)&&content.includes(article.ending.away.text));
 assert.match(content,/href="#kt-5795543-2"/);
 assert.match(content,/تعادل بلا أهداف/);
});
test('the final block rejects unsupported rank, repeated takeaways and invalid section links',async()=>{
 for(const set of [a=>{a.ending.home.section=4;},a=>{a.ending.away.text=a.ending.home.text;},a=>{a.ending.home.text='صعد الفريق إلى الصدارة بعد النقاط من هذا اللقاء، وهي نتيجة لا تربطها الفقرة بأي مصدر رسمي قابل للتحقق.';}]){
  const a=structuredClone(article);set(a);assert.notEqual(endingIssue(a),'');
  const r=rig({analysis:a});assert.match((await r.run('apply')).errors[0].code,/^ENDING_/);assert.equal(r.writes(),0);
 }
});
const goal=(side,time,score)=>({[`${side}_scorer`]:'لاعب',time:String(time),score});
test('result effects vary with winner, comeback, competition format and reliable goal order',()=>{
 const g={...fixture,home_score:2,away_score:1,stage_name:'مرحلة الدوري',goalscorers:[goal('home',34,'1 - 0'),goal('away',73,'1 - 1'),goal('home',78,'2 - 1')]};
 const late=matchEffects(g);assert.match(late.home,/استعاد التقدم.*ثلاث نقاط/);assert.match(late.away,/بالتعادل.*بلا نقاط/);
 const comeback=matchEffects({...g,goalscorers:[goal('away',34,'0 - 1'),goal('home',73,'1 - 1'),goal('home',78,'2 - 1')]});assert.match(comeback.home,/قلب التأخر/);
 assert.doesNotMatch(matchEffects({...g,stage_name:'ربع النهائي'}).home,/نقاط|تأهل|إقصاء/);
 assert.doesNotMatch(matchEffects({...g,goalscorers:[goal('away',34,'1 - 0'),...g.goalscorers.slice(1)]}).home,/استعاد التقدم|قلب التأخر/);
 const away=matchEffects({...g,home_score:0,away_score:2,goalscorers:[]});assert.match(away.away,/بفارق أكثر من هدف.*ثلاث نقاط/);
});
test('a one-sided tactical piece cannot become a published article',async()=>{
 for(const mutate of [a=>{a.sections[1].side='home';},a=>{a.sections[1].body=a.sections[1].body.replace('مانشستر يونايتد','الفريق المنافس');}]){
  const a=structuredClone(article);mutate(a);const r=rig({analysis:a});
  assert.match((await r.run('apply')).errors[0].code,/^TEAM_COVERAGE_/);assert.equal(r.writes(),0);
 }
});
test('a substantiated fourth section and a fuller reading of both teams can publish',async()=>{
 const a=structuredClone(article);const q='from the wide channel the full back pressed after the turnover';
 a.sections[0].body+='\nالفقرة الإضافية تشرح لماذا ترك هذا التحرك مساحة بعد خط الضغط، من دون ادعاء أن التقدم كان قاعدة ثابتة في كل هجمة.';
 a.sections.push({side:'extra',heading:'رد إضافي عند فقد الكرة',body:'في المثال الإضافي انطلق الظهير للضغط انطلاقًا من القناة الجانبية عقب فقد الكرة. هذه حالة مختلفة عن الضغط الأول، وهي تشرح رد الفعل بعد الفقد من دون تعميمه على سائر الأحداث.',evidence_quote:q,source_urls:[url]});
 a.ending.takeaway.section=4;
 assert.equal(teamCoverageIssue(a.sections,fixture),'');
 const r=rig({analysis:a,src:[{...source,body:source.body+' '+q}]});assert.equal((await r.run('apply')).published,true);
 assert.match(r.payload().content,/رد إضافي عند فقد الكرة/);
});

const nightAt=(h)=>Date.parse(`${day}T${h}:00+01:00`);
function nightRig(start, results){
 let time=start;const sleeps=[],checks=[];
 const run=async({mode,clock})=>{assert.equal(mode,'apply');checks.push(clock());return results[checks.length-1];};
 const task=(env={})=>autoPublishNightly({env,clock:()=>time,sleep:async ms=>{assert.ok(ms>=0);sleeps.push(ms);time+=ms;},run});
 return {task,sleeps,checks};
}
test('night launch queued at 22:55 waits to 23:00 Algeria and retries only after a safe skip',async()=>{
 const r=nightRig(nightAt('22:55'),[{published:false,reason:'NO_SAME_DAY_FINALS'},{published:true}]);
 assert.deepEqual(await r.task(),{published:true,priorCheck:{reason:'NO_SAME_DAY_FINALS',day,errors:[]}});
 assert.deepEqual(r.checks,[nightAt('23:00'),nightAt('23:20')]);assert.deepEqual(r.sleeps,[5*60_000,20*60_000]);
});
test('late arrival inside the window checks immediately; success or an uncertain write is never retried',async()=>{
 for(const result of [{published:true},{published:false,attempted:true,reason:'WRITE_SENT_UNCONFIRMED'}]){
  const r=nightRig(nightAt('23:22'),[result]);assert.deepEqual(await r.task(),result);assert.deepEqual(r.checks,[nightAt('23:22')]);assert.deepEqual(r.sleeps,[]);
 }
});
test('night run rejects afternoon/evening-gap and after 23:55 starts, while allowing 00:00-14:00 catch-up for yesterday',async()=>{
 for(const start of [nightAt('14:05'),nightAt('19:30'),nightAt('22:20'),nightAt('23:56')]){
  const r=nightRig(start,[]);assert.equal((await r.task()).reason,'SCHEDULE_OUTSIDE_ALGERIA_WINDOW');assert.deepEqual(r.checks,[]);
 }
 for(const ts of ['2026-12-03T01:58:00+01:00','2026-12-03T08:15:00+01:00','2026-12-03T13:45:00+01:00']){
  const seen=[];
  const res=await autoPublishNightly({clock:()=>Date.parse(ts),run:async opts=>{seen.push(opts);return {published:true};}});
  assert.equal(res.published,true);
  assert.equal(seen[0].targetDay,'2026-12-02');
  assert.equal(seen[0].nightOffset,0);
 }
});
test('night run preserves no-write diagnostics and does not retry beyond the start cutoff',async()=>{
 const result={published:false,day,reason:'NO_VERIFIED_NEW_ANALYSIS',errors:[{matchId:'1234',code:'NO_EXACT_TACTICAL_SOURCE'}]};
 const r=nightRig(nightAt('23:51'),[result]);assert.deepEqual(await r.task(),result);assert.equal(r.checks.length,1);
 const paused=nightRig(nightAt('22:55'),[]);assert.equal((await paused.task({KOROVA_TACTICAL_AUTO_PAUSE:'1'})).reason,'PAUSED');assert.deepEqual(paused.sleeps,[]);
});

test('uncaught upstream error never silently gets a second scheduled attempt',async()=>{
 let calls=0;await assert.rejects(autoPublishNightly({clock:()=>nightAt('23:00'),run:async()=>{calls++;throw Error('upstream unconfirmed');},sleep:async()=>assert.fail('no retry after unclassified failure')}), /upstream unconfirmed/);assert.equal(calls,1);
});

test('same-day source requests pair each publisher name with its own allowed domains',async()=>{
 const queries=[];
 const lookup=await findMatchSpecificSources(fixture,{automatic:true,apiKey:'test',fetchImpl:async(_u,init)=>{
  const q=JSON.parse(init.body);queries.push(q);
  if(q.include_domains[0]!=='coachesvoice.com')return obj({results:[]});
  return obj({results:[{title:`Newcastle United vs Manchester United — tactical analysis ${day}`,
   url:'https://www.coachesvoice.com/cv/test-fixture',raw_content:'Newcastle United shaped the press against Manchester United. The midfield covered the space behind the high press. '.repeat(15)}]});
 }});
 assert.match(queries[0].query,/Guardian/);assert.deepEqual(queries[0].include_domains,['theguardian.com']);
 assert.match(queries[1].query,/Coaches Voice/);assert.deepEqual(queries[1].include_domains,['coachesvoice.com']);
 assert.match(queries[2].query,/The Athletic/);assert.equal(queries.length,3);
 for(const query of queries)assert.equal(query.query.split(day).length,2);
 assert.equal(lookup.results[0].type,'analysis');
});

test('official fallback accepts same Algeria day substantive analysis but not general match news',async()=>{
 const look=()=>findMatchSpecificSources(fixture,{automatic:true,apiKey:'test',fetchImpl:async(_u,init)=>{
  const q=JSON.parse(init.body);if(!q.include_domains.includes('ligue1.com'))return obj({results:[]});
  const raw='Newcastle United vs Manchester United. Le bloc defensif et la relance sous pression étaient au cœur de cette séquence. '.repeat(12);
  return obj({results:[
   {title:'Newcastle United vs Manchester United: analyse tactique',url:'https://ligue1.com/tactical',raw_content:raw,published_date:'2026-12-01T23:20:00Z'},
   {title:'Newcastle United vs Manchester United: match report',url:'https://ligue1.com/match-report',raw_content:raw,published_date:'2026-12-01T23:20:00Z'},
   {title:'Newcastle United vs Manchester United: analyse tactique',url:'https://ligue1.com/next-day',raw_content:raw,published_date:'2026-12-02T23:10:00Z'},
  ]});
 }});
 const r=await look();assert.deepEqual(r.results.map(x=>[x.url,x.type]),[['https://ligue1.com/tactical','analysis'],['https://ligue1.com/match-report','official']]);
});

test('22:35 Algeria runner waits until 23:00; backup starts immediately and scans the next group',async()=>{
 const early=nightRig(nightAt('22:35'),[{published:true}]);
 assert.equal((await early.task()).published,true);assert.deepEqual(early.checks,[nightAt('23:00')]);
 let calls=0;
 const result=await autoPublishNightly({clock:()=>nightAt('23:17'),backup:true,sleep:async()=>assert.fail('backup must not sleep'),run:async opts=>{
  calls++;assert.equal(opts.nightOffset,8);return {published:false,reason:'NO_SAME_DAY_FINALS'};
 }});
 assert.equal(calls,1);assert.equal(result.reason,'NO_SAME_DAY_FINALS');
});

test('an ambiguous Blogger POST keeps the daily claim: a second workflow does not write',async()=>{
 let locked=false;const claim=async()=>{if(locked)return false;locked=true;return true;};
 const first=rig({claim,uncertain:true}),backup=rig({claim});
 assert.equal((await first.run('apply')).reason,'WRITE_SENT_UNCONFIRMED');
 assert.equal((await backup.run('apply')).reason,'TACTICAL_DAY_ALREADY_CLAIMED');
 assert.equal(first.writes(),1);assert.equal(backup.writes(),0);
 const unavailable=rig({claim:async()=>{throw new Error('lock unavailable');}});
 await assert.rejects(unavailable.run('apply'),/lock unavailable/);assert.equal(unavailable.writes(),0);
});

test('Git ref claim succeeds once, verifies collision, and fails closed without permissions',async()=>{
 const sha='a'.repeat(40),env={KOROVA_TACTICAL_GITHUB_TOKEN:'test',GITHUB_REPOSITORY:'org/repo',GITHUB_SHA:sha};
 let posts=0;const ref=`refs/tags/korova-tactical-attempt/${day}`;
 const fetchImpl=async(url,opts)=>{
  if(opts.method==='POST'){
   assert.equal(url,'https://api.github.com/repos/org/repo/git/refs');assert.deepEqual(JSON.parse(opts.body),{ref,sha});
   return posts++===0?new Response(JSON.stringify({ref,object:{sha}}),{status:201}):new Response('{}',{status:422});
  }
  assert.equal(url,`https://api.github.com/repos/org/repo/git/ref/tags/korova-tactical-attempt/${day}`);
  return obj({ref});
 };
 assert.equal(await claimTacticalDay(day,{env,fetchImpl}),true);assert.equal(await claimTacticalDay(day,{env,fetchImpl}),false);
 await assert.rejects(claimTacticalDay(day,{env,fetchImpl:async()=>new Response('{}',{status:403})}),{code:'TACTICAL_DAY_LOCK_HTTP_403'});
 await assert.rejects(claimTacticalDay(day,{env,fetchImpl:async()=>new Response('{}',{status:422})}),{code:'TACTICAL_DAY_LOCK_COLLISION_UNCONFIRMED'});
});

test('competition diversity keeps four fixtures from one league from blocking other leagues',()=>{
 const rows=[
  ...['10','11','12','13'].map(id=>({id,league_name:'الدوري المصري'})),
  {id:'14',league_name:'الدوري الإيطالي'},{id:'15',league_name:'الدوري البرتغالي'},
  {id:'16',league_name:'دوري أبطال أوروبا'},
 ];
 const queue=interleaveTacticalFixtures(rows);
 assert.deepEqual(queue.map(m=>m.id),['16','14','10','15','11','12','13']);
});

test('manual analysis finds a verified fourth fixture without writing to Blogger in preview',async()=>{
 const rows=['1111','2222','3333',fixture.id].map(id=>({...fixture,id}));
 const checks=[];
 const outcome=await autoPublish({mode:'preview',clock:()=>now,
  fetchImpl:async(input,init={})=>{
   assert.equal(init.method??'GET','GET');const u=new URL(input);assert.equal(u.hostname,'api.korova.dpdns.org');
   return u.searchParams.get('type')==='matches'?obj({success:true,date:day,matches:rows}):obj({success:true,match:rows.find(m=>m.id===u.searchParams.get('matchId'))});
  },lookup:async m=>{checks.push(m.id);return {results:m.id===fixture.id?[source]:[]};},analyze:async()=>structuredClone(article),
 });
 assert.deepEqual(checks,rows.map(m=>m.id));assert.equal(outcome.reason,'PREVIEW_READY');assert.equal(outcome.matchId,fixture.id);
});

test('regional Italian search promotes a matched technical report, not a match recap or old analysis',async()=>{
 const m={...fixture,home:'أتالانتا',away:'جنوى',league_name:'الدوري الإيطالي',country_name:'إيطاليا'};
 const calls=[];const html='Atalanta Genoa. Analisi della costruzione con pressione alta e transizione difensiva. '.repeat(15);
 const result=await findMatchSpecificSources(m,{automatic:true,apiKey:'mock',fetchImpl:async(_url,{body})=>{
  const q=JSON.parse(body);calls.push(q);
  if(!q.query.includes('analisi tattica'))return obj({results:[]});
  assert.ok(q.include_domains.includes('legaseriea.it'));
  return obj({results:[
   {url:'https://www.legaseriea.it/it/atalanta-genoa-tactics',title:`Atalanta Genoa analisi tattica ${day}`,raw_content:html},
   {url:'https://www.legaseriea.it/it/atalanta-genoa-recap',title:`Atalanta Genoa match report ${day}`,raw_content:html},
   {url:'https://www.legaseriea.it/it/atalanta-genoa-older',title:'Atalanta Genoa analisi tattica 2024-03-23',raw_content:html},
  ]});
 }});
 assert.equal(calls.length,5);assert.match(calls.at(-1).query,/atalanta genoa/i);
 assert.deepEqual(result.results.map(r=>r.type),['analysis','official']);
});

test('a Tavily zero-match result can recover from a vetted Guardian RSS report without accepting previews or conflicting scores',async()=>{
 const guardian='https://www.theguardian.com/football/2026/dec/02/newcastle-man-united-match-report';
 const match={...fixture,home_score:2,away_score:0};
 const title='Newcastle United beat Manchester United';
 const rss=`<rss><channel><item><title>${title}</title><link>${guardian}</link><pubDate>${day}T21:55:00Z</pubDate><category>Newcastle United</category><category>Manchester United</category></item></channel></rss>`;
 const paragraphs=Array.from({length:12},()=>'<p>Newcastle United remained compact without the ball as Manchester United pushed the midfield higher under pressure.</p>').join('');
 const html=(description)=>`<meta property="og:url" content="${guardian}"><meta property="og:description" content="${description}"><meta property="article:published_time" content="${day}T21:55:00Z"><article><div id="maincontent">${paragraphs}</div></article>`;
 const directCache=new Map();let feeds=0;
 const call=(description,now=`${day}T22:50:00Z`)=>findMatchSpecificSources(match,{apiKey:'fixture',automatic:true,directCache,directNow:Date.parse(now),fetchImpl:async (u,opts)=>{
  const url=new URL(u);
  if(url.hostname==='api.tavily.com')return obj({results:[]});
  assert.equal(opts.method,undefined);assert.equal(opts.redirect,'error');assert.equal(url.hostname,'www.theguardian.com');
  if(url.pathname==='/football/rss'){feeds++;return new Response(rss,{headers:{'content-type':'text/xml'}});}
  assert.equal(url.href,guardian);return new Response(html(description),{headers:{'content-type':'text/html'}});
 }});
 assert.equal((await call('Newcastle United earned a 2-0 win over Manchester United',`${day}T21:30:00Z`)).direct,'no_indexed_match');
 assert.equal((await call('Manchester United earned a 2-0 win over Newcastle United')).direct,'article_not_verified');
 assert.equal((await call('Newcastle United earned a 3-0 win over Manchester United')).direct,'article_not_verified');
 const ok=await call('Newcastle United earned a 2-0 win over Manchester United');
 assert.equal(ok.status,'ok');assert.equal(ok.direct,'verified');assert.equal(ok.results[0].url,guardian);assert.equal(ok.results[0].type,'analysis');assert.equal(feeds,1);
});

test('regional searches across Italy, Spain and Portugal still require the exact finished fixture and tactical content',async()=>{
 const cases=[
  ['يوفنتوس','مونزا','الدوري الإيطالي','Juventus','Monza','sport.sky.it',`https://sport.sky.it/calcio/serie-a/2026/12/02/juventus-monza-analisi`,'costruzione, pressing, blocco e ripartenza'],
  ['إسبانيول','سيلتا فيغو','الدوري الإسباني','Espanyol','Celta Vigo','elpais.com',`https://elpais.com/deportes/futbol/${day}/espanyol-celta-analisis.html`,'salida de balón, presión, bloque y transición'],
  ['بنفيكا','سبورتينغ براغا','الدوري البرتغالي','Benfica','Sporting Braga','abola.pt',`https://www.abola.pt/noticias/benfica-braga-analise-${day}`,'construção, pressão, bloco e transição'],
 ];
 for(const [home,away,league_name,h,v,domain,url,vocab] of cases){
  const m={...fixture,home,away,league_name,home_score:2,away_score:1};
  const q=async (wrong=false,preview=false)=>findMatchSpecificSources(m,{apiKey:'stub',automatic:true,fetchImpl:async (_u,{body})=>{
   if(!JSON.parse(body).include_domains.includes(domain))return obj({results:[]});
   const description=`${h} ${v} ${wrong?'1-2':'2-1'}`;
   return obj({results:[{title:`${description} ${preview?'previa':'análisis'} ${day}`,url,raw_content:Array.from({length:16},(_,i)=>`${i%2?h:v} ${vocab}, movimentos e estrutura em vários momentos de jogo, exemplo ${i}.`).join(' ')}]});
  }});
  assert.equal((await q()).results[0]?.type,'analysis',league_name);
  assert.equal((await q(true)).results[0]?.type,'media');
  assert.equal((await q(false,true)).results[0]?.type,'media');
 }
});

test('direct Serie A source requires the final badge, canonical URL, date and ordered score; no live or pre-match prose',async()=>{
 const match={...fixture,home:'يوفنتوس',away:'مونزا',league_name:'🇮🇹 الدوري الإيطالي',home_score:2,away_score:1};
 const pub=`${day}T21:20:00Z`, slug=`https://sport.sky.it/calcio/serie-a/partite/2026/giornata-15/juventus-monza/risultato-gol`;
 const summary='La Juventus attacca ma il Monza difende basso, chiudendo lo spazio centrale e proteggendo il secondo palo. '.repeat(4);
 const posts=['12\' - La Juventus apre la manovra per trovare un compagno tra i difensori del Monza.','54\' - Il Monza difende il centro e cerca la ripartenza sulla destra alle spalle del terzino.','79\' - La Juventus trova una imbucata dalla fascia quando la difesa ospite si allarga.','82\' - La manovra del Monza rallenta perché la Juventus si schiera a protezione della propria metà campo.','0\' - TEST_PREVIEW esclusa, Juventus e Monza tra gli spazi prima del calcio di inizio.','91\' - Ammonizione per proteste senza altro contesto tecnico.'];
 const run=(change={})=>findMatchSpecificSources(match,{apiKey:'stub',automatic:true,directNow:Date.parse(`${day}T22:25:00Z`),fetchImpl:async(u)=>{
  const address=String(u);
  if(address.startsWith('https://api.tavily.com/'))return obj({results:[]});
  if(address.endsWith('/rss/sport.xml'))return new Response(`<rss><item><link>${slug}</link><title>Juventus-Monza 2-1, risultato finale</title><pubDate>${change.rssDate||'mer, 02 dic 2026 21:20:00 GMT'}</pubDate></item></rss>`,{headers:{'content-type':'text/xml'}});
  if(address===slug)return new Response(`<meta property="og:url" content="${change.canonical||slug}"><meta property="og:description" content="Juventus-Monza 2-1, risultato finale"><span class="ftbl__match-status__label">${change.status||'Fine'}</span><span class="ftbl__match-data__label-datelong">Giornata 15 - mercoledì ${change.date||'2 dicembre 2026'}</span><span class="ftbl__match-countdown__result">${change.score||'2 - 1'}</span><div class="c-article-abstract wrap"><p>${summary}</p></div>${posts.map((x,i)=>`<div class="lvbg-post"><div class="lvbg-post__body"><p>${x} ${i<4?'La lettura riguarda solo la fase specifica di questo confronto.':''}</p></div></div>`).join('')}`,{headers:{'content-type':'text/html'}});
  return new Response('',{status:404});
 }});
 const ok=await run();assert.equal(ok.skyDirect,'verified');assert.equal(ok.results[0].date,pub.slice(0,-1)+'.000Z');assert.match(ok.results[0].body,/ripartenza/);assert.doesNotMatch(ok.results[0].body,/TEST_PREVIEW|Ammonizione/);
 for(const change of [{status:'In corso'},{score:'1 - 2'},{date:'1 dicembre 2026'},{canonical:slug+'/altro'},{rssDate:'mer, 02 dic 2026 19:15:00 GMT'}])assert.equal((await run(change)).results.length,0);
});

test('Italpress direct report is available only to automatic tactics and requires matching publication metadata',async()=>{
 const match={...fixture,home:'أتالانتا',away:'جنوى',league_name:'الدوري الإيطالي',home_score:2,away_score:0};
 const slug='https://www.italpress.com/latalanta-vince-contro-il-genoa-2-0/';
 const report=["L’Atalanta alza il proprio baricentro per preparare la ricezione alle spalle del centrocampo avversario.","Il Genoa protegge la mediana con un blocco stretto che chiude i passaggi verso la punta.","L’assetto tattico del Genoa obbliga i padroni di casa a cambiare lato prima di trovare la profondità.","Dalla rimessa laterale la squadra trova uno spazio sulla fascia e sposta il gioco prima della conclusione."].join(' ');
 const run=(published='2026-12-02T21:20:00Z',automatic=true)=>findMatchSpecificSources(match,{apiKey:'stub',automatic,directNow:Date.parse(`${day}T22:25:00Z`),fetchImpl:async(u)=>{
  const address=String(u);
  if(address.startsWith('https://api.tavily.com/'))return obj({results:[]});
  if(address==='https://www.italpress.com/feed/')return new Response(`<rss><item><title>Atalanta vince 2-0 contro il Genoa</title><link>${slug}</link><pubDate>Wed, 02 Dec 2026 21:20:00 GMT</pubDate></item></rss>`,{headers:{'content-type':'text/xml'}});
  if(address===slug)return new Response(`<meta property="article:published_time" content="${published}"><meta property="og:type" content="article"><meta property="og:url" content="${slug}"><meta property="og:description" content="Atalanta vince 2-0 contro il Genoa"><article><div class="td-post-content"><!-- content --><p>${report.repeat(4)}</p></div></article>`,{headers:{'content-type':'text/html'}});
  return new Response('',{status:404});
 }});
 const ok=await run();assert.equal(ok.italpressDirect,'verified');assert.equal(ok.results[0].url,slug);
 assert.equal((await run('2026-12-01T21:20:00Z')).results.length,0);
 assert.equal((await run(undefined,false)).results.length,0);
});

test('allowNextDay accepts next-day overnight tactical analysis while rejecting two days later',async()=>{
 const raw='Newcastle United vs Manchester United. Le bloc defensif et la relance sous pression étaient au cœur de cette séquence. '.repeat(12);
 const run=(allowNextDay)=>findMatchSpecificSources(fixture,{automatic:true,allowNextDay,apiKey:'test',fetchImpl:async(_u,init)=>{
  const q=JSON.parse(init.body);if(!q.include_domains.includes('ligue1.com'))return obj({results:[]});
  return obj({results:[
   {title:'Newcastle United vs Manchester United: analyse tactique',url:'https://ligue1.com/next-morning',raw_content:raw,published_date:'2026-12-03T06:30:00Z'},
   {title:'Newcastle United vs Manchester United: analyse tactique',url:'https://ligue1.com/two-days-later',raw_content:raw,published_date:'2026-12-04T06:30:00Z'},
  ]});
 }});
 assert.equal((await run(false)).results.length,0);
 const allowed=await run(true);
 assert.deepEqual(allowed.results.map(x=>x.url),['https://ligue1.com/next-morning']);
});
