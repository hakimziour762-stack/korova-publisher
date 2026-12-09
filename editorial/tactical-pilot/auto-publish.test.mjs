import test from 'node:test';
import assert from 'node:assert/strict';
import { autoPublish } from './auto-publish.mjs';

const day='2026-12-02', now=Date.parse(`${day}T22:25:00+01:00`);
const fixture={id:'5795543',date:day,time:`${day}T20:00`,home:'نيوكاسل يونايتد',away:'مانشستر يونايتد',league_name:'الدوري الإنجليزي الممتاز',home_score:0,away_score:0,status:'finished',status_text:'FT',goalscorers:[],statistics:[]};
const listing={...fixture,status_text:'FT awarded'}; // Worker list conversion; details must independently say FT.
const url='https://www.coachesvoice.com/cv/example-fixture/';
const quotes=['the midfield stepped up when the first press was bypassed','the winger covered the wide lane behind the advancing full back','the back line dropped when the opponent played beyond the first wave'];
const source={url,type:'analysis',publisher:'Coaches’ Voice',contentAvailable:true,matchBasis:'date',body:quotes.join('. ')+ ' '.repeat(850)};
const article={axis:'press',title_angle:'إغلاق مسار التمريرة الأولى عند خروج الخصم',thesis:'تربط القراءة بين توجيه التمريرة الأولى وموقع لاعب الوسط خلف المهاجم عند فقدان المبادرة، من دون تعميم السلوك المرصود على المباراة كاملة.',limitations:['النص يصف حالات محددة ولا يقدم قياسا زمنيا متصلا لكل مراحل المواجهة.'],sections:quotes.map((evidence_quote,i)=>({heading:['مسار التمريرة الأولى','ما وراء الجناح','حدود التقدم'][i],body:[
 'يعرض المصدر حالة تقدم لاعب الوسط بعد تجاوز خط الضغط الأول. الفكرة هنا ليست عدد الضغوط، بل المساحة التي أصبحت متاحة أمام مستقبل التمريرة بعد تحرك خط الوسط.',
 'في حالة أخرى، يصف النص عودة الجناح لتغطية الجهة خلف الظهير المتقدم. يغير ذلك موقع التمريرة التالية المتاحة، لكنه لا يكفي لوصف النظام الدفاعي خلال المواجهة كلها.',
 'يذكر النص تراجع خط الدفاع عندما تجاوز الخصم الموجة الأولى. يحد ذلك من تعميم فرضية التقدم، إذ توضح هذه الحالة أن الاستجابة ارتبطت أيضا بمسار خروج الكرة.'
 ][i],source_urls:[url],evidence_quote}))};
const creds={GOOGLE_CLIENT_ID:'id',GOOGLE_CLIENT_SECRET:'testsecret',GOOGLE_REFRESH_TOKEN:'refresh'};
const publicURL='https://korovasa.blogspot.com/2026/12/test.html';
const obj=x=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
function rig({rows=[listing],details=fixture,posts=[],analysis=article,src=[source],uncertain=false,badRead=false,lateList,clock=()=>now,env=creds}={}){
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
 const opts={env,clock,fetchImpl,lookup:async()=>({results:src}),analyze:async(...args)=>{assert.equal(args[2].automatic,true);return structuredClone(analysis);}};
 return {run:mode=>autoPublish({...opts,mode}),calls,payload:()=>payload,writes:()=>calls.filter(x=>x.method==='POST'&&x.u.hostname==='www.googleapis.com').length};
}
test('manual preview has no Google requests; renders a match-specific tactical article',async()=>{
 const r=rig();assert.equal((await r.run('preview')).reason,'PREVIEW_READY');assert.equal(r.calls.length,2);
});
test('apply uses the real renderer and fact guard, posts one, then verifies LIVE and public HTTP',async()=>{
 const r=rig();const out=await r.run('apply');assert.equal(out.published,true,JSON.stringify(out));assert.equal(out.url,publicURL);assert.equal(r.writes(),1);
 assert.match(r.payload().content,/KOROVA_TACTICAL_AUTOMATIC:v1; axis:press/);assert.match(r.payload().content,/مادة الاستدلال/);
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
