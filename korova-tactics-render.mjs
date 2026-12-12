import { analyzeTacticalMatch, fmt, teamPlayers, form, goals, coachEvents, statValue, normalizedVarEvents } from './korova-tactics-engine.mjs';
import { domainInfo } from './korova-tactics-sources.mjs';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e = esc;
const stat = (m,n,side) => statValue(m,n,side);
const names = { 'Ball possession':'الاستحواذ (%)','Expected goals (xG)':'الأهداف المتوقعة xG','Total shots':'إجمالي التسديدات','Shots on target':'التسديدات على المرمى','Touches in opposition box':'لمسات في منطقة الخصم','Big chances':'فرص محققة','Accurate passes':'التمريرات الدقيقة','Accurate long balls':'الكرات الطويلة الدقيقة','Accurate crosses':'العرضيات الدقيقة','Tackles':'التدخلات','Interceptions':'الاعتراضات','Blocks':'الصدّات','Clearances':'الإبعادات','Successful dribbles':'المراوغات الناجحة','Distance covered':'المسافة المقطوعة'};
function statGrid(m) {
  const rows = Object.entries(names).map(([key,label])=>({label,h:stat(m,key,'home'),a:stat(m,key,'away')})).filter(x=>x.h!=null||x.a!=null).slice(0,10);
  if(!rows.length) return '<p>لا تتوفر إحصاءات كافية لعرض مقارنة رقمية موثوقة.</p>';
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:9px">${rows.map(x=>`<div style="background:#0e1722;border:1px solid #233242;border-radius:9px;padding:10px"><small style="color:#94a3b8">${e(x.label)}</small><div style="font-weight:800;color:#f8fafc;margin-top:4px">${e(fmt(x.h))} <span style="color:#64748b">—</span> ${e(fmt(x.a))}</div></div>`).join('')}</div><p style="font-size:12px;color:#94a3b8">ترتيب القيم: ${e(m.home ?? 'الفريق الأول')} — ${e(m.away ?? 'الفريق الثاني')}.</p>`;
}
function pitchSvg(m) {
 const teams=[['home',m.home ?? 'الفريق الأول','#38bdf8'],['away',m.away ?? 'الفريق الثاني','#fbbf24']];
 const marks=[], plotted=[];
 for (const [side,team,color] of teams) {
  const players=teamPlayers(m,side);
  const shape=form(m,side);
  const formation=shape.split(/\s*[-–]\s*/).map(Number);
  if(players.length!==11 || !/^[1-6](?:\s*[-–]\s*[1-6]){1,4}$/.test(shape) || formation.reduce((a,b)=>a+b,0)!==10){
   marks.push(`<text x="350" y="${side==='home'?177:604}" text-anchor="middle" font-size="16" fill="${color}">${e(team)}: تشكيل موثّق غير مكتمل</text>`);
   continue;
  }
  plotted.push(side);
  const home=side==='home';
  marks.push(`<text x="350" y="${home?24:772}" text-anchor="middle" font-size="17" font-weight="700" fill="${color}">${e(team)} · ${e(form(m,side)||formation.join('-'))}</text>`);
  const keeper=players[0];
  const keeperY=home?72:708;
  marks.push(`<g data-side="${side}" data-player="${e(keeper.name)}" data-y="${keeperY}"><title>${e(keeper.name)}</title><circle cx="350" cy="${keeperY}" r="19" fill="#101a27" stroke="${color}" stroke-width="3"/><text x="350" y="${keeperY+5}" text-anchor="middle" font-size="12" fill="#fff">${e(keeper.number ?? '—')}</text><text x="350" y="${home?keeperY+37:keeperY-28}" text-anchor="middle" font-size="12" fill="#e2e8f0">${e(keeper.name.slice(0,13))}</text></g>`);
  let offset=1;
  formation.forEach((count,rowIndex)=>{
   const row=players.slice(offset,offset+count); offset+=count;
   // Keep each side entirely in its own half: home above midfield, away below it.
   const depth=150 + rowIndex*(190/Math.max(1,formation.length-1));
   const y=home?depth:780-depth;
   row.forEach((player,j)=>{
    const x=60+(j+1)*580/(count+1);
    marks.push(`<g data-side="${side}" data-player="${e(player.name)}" data-y="${Math.round(y)}"><title>${e(player.name)}</title><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="18" fill="#101a27" stroke="${color}" stroke-width="3"/><text x="${x.toFixed(1)}" y="${(y+4).toFixed(1)}" text-anchor="middle" font-size="12" fill="#fff">${e(player.number ?? '—')}</text><text x="${x.toFixed(1)}" y="${(home?y+34:y-24).toFixed(1)}" text-anchor="middle" font-size="11" fill="#e2e8f0">${e(player.name.slice(0,12))}</text></g>`);
   });
  });
 }
 if(!plotted.length) return '<p style="color:#cbd5e1">التشكيلان غير مكتملين في المصدر؛ لا نرسم تمركزًا تخمينيًا.</p>';
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 790" width="100%" role="img" aria-label="رسم التشكيل الأساسي للفريقين، كل فريق في نصف منفصل"><rect width="700" height="790" rx="16" fill="#0b1722"/><rect x="30" y="35" width="640" height="710" fill="#0e3537" stroke="#8ba9ad" stroke-width="2"/><path d="M31 125H669M31 302H669M31 479H669M31 656H669" stroke="#ffffff" opacity=".045" stroke-width="88"/><path d="M30 390H670" stroke="#8ba9ad" fill="none"/><circle cx="350" cy="390" r="62" fill="none" stroke="#6b8798"/><rect x="175" y="35" width="350" height="105" fill="none" stroke="#6b8798"/><rect x="175" y="640" width="350" height="105" fill="none" stroke="#6b8798"/><text x="45" y="410" fill="#94a3b8" font-size="11">الوسط</text>${marks.join('')}<text x="350" y="787" text-anchor="middle" fill="#94a3b8" font-size="10">كل فريق في نصف مستقل؛ توزيع تقريبي حسب الرسم، وليس بيانات تمركز لحظية.</text></svg>`;
}
function scoreSvg(a,{isTactical=false}={}) { const m=a.match; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="100%" role="img" aria-label="KOROVA TACTICS ${e(a.home)} ضد ${e(a.away)}" direction="ltr"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#07111d"/><stop offset="1" stop-color="#183047"/></linearGradient></defs><rect width="1200" height="630" rx="24" fill="url(#bg)"/><text x="600" y="95" fill="#fbbf24" text-anchor="middle" font-family="Arial,sans-serif" font-size="30" font-weight="700">KOROVA TACTICS</text><text x="600" y="156" fill="#e2e8f0" text-anchor="middle" font-family="Arial,sans-serif" font-size="25">${isTactical?'قراءة تكتيكية للمباراة':'تقرير المباراة · الأرقام والأحداث'}</text><text x="350" y="330" fill="#fff" text-anchor="middle" font-family="Arial,sans-serif" font-size="44">${e(a.home)}</text><text x="850" y="330" fill="#fff" text-anchor="middle" font-family="Arial,sans-serif" font-size="44">${e(a.away)}</text><text x="600" y="340" fill="#fbbf24" text-anchor="middle" font-family="Arial,sans-serif" font-size="68" font-weight="800" direction="ltr" unicode-bidi="bidi-override">${e(a.score)}</text><text x="600" y="435" fill="#94a3b8" text-anchor="middle" font-family="Arial,sans-serif" font-size="22">${e(m.league_name ?? m.league ?? 'مباراة كرة قدم')} · ${e(m.date ?? '')}</text><text x="600" y="560" fill="#38bdf8" text-anchor="middle" font-family="Arial,sans-serif" font-size="18">قراءة مبنية على بيانات المواجهة المتاحة</text></svg>`; }
const h3=(title)=>`<h3 style="color:#e7aa20;font-size:19px;font-weight:800;margin:30px 0 12px;border-bottom:2px solid #233242;padding-bottom:8px">${title}</h3>`;
const p=(body)=>`<p style="margin:0 0 16px;line-height:2;color:#e2e8f0;font-size:16px;text-align:justify">${body}</p>`;
const card=(body)=>`<div style="background:#0e1722;border-right:3px solid #38bdf8;border-radius:7px;padding:12px 14px;margin:0 0 10px;line-height:1.9;color:#cbd5e1">${body}</div>`;
function matchFlowReading(a){
 const red=a.context.redCards[0], first=a.context.goals[0];
 const parts=[];
 if(red&&first&&red.minute!=null&&first.minute!=null&&red.minute<first.minute){const team=red.side==='home'?a.home:a.away;parts.push(`السياق الأبرز هنا أن ${team} أكمل بقية المواجهة بنقص عددي بعد طرد د.${red.time}، ثم جاء أول هدف في د.${first.time}. هذا يسبق النتيجة زمنياً، لكنه لا يثبت وحده أن الطرد سبب الهدف؛ والإحصاءات المتاحة إجمالية ولا تفصل ما قبل الطرد عمّا بعده.`);}
 else if(red){const team=red.side==='home'?a.home:a.away;parts.push(`سُجل طرد لاعب من ${team} في د.${red.time||'غير محددة'}؛ يلزم قراءة ما جرى بعده على ضوء النقص العددي، من دون نسبة النتيجة إليه وحده.`);}
 const early=a.context.goals.filter(g=>g.minute!=null&&g.minute<=15);
 if(early.length>=2)parts.push(`تغيّرت النتيجة مبكراً: ${early.map(g=>`د.${g.time}`).join(' و')}؛ هذا جعل بقية اللقاء تُلعب من حالة نتيجة متغيرة، لكن لا توجد إحصاءات مقسمة زمنياً لإثبات كيف تبدلت الخطة بعد ذلك.`);
 if(!parts.length)parts.push('تسلسل النتيجة والأحداث المسجل هو سياق القراءة؛ لا تتوفر بيانات مقسمة حسب فترات المباراة كي ننسب تغيّر الاستحواذ أو الضغط إلى هدف أو تبديل بعينه.');
 return parts.map(e).join('<br>');
}

function matchSourceBlock(sourceLookup={}, context={}, match={}){
 const results=Array.isArray(sourceLookup.results)?sourceLookup.results:[];
 const indexText=results.map(r=>`${r.title||''} ${r.snippet||''}`);
 const signals=[];
 for(let i=0;i<results.length;i++){const r=results[i],t=indexText[i];
  if(/red card|sent off|dismissed|expuls|بطاقة حمراء|طرد|طُرد/i.test(t)&&context.redCards?.length){const card=context.redCards[0];signals.push(`تغطية ${e(r.publisher)} تذكر الطرد، وهو متطابق مع سجل المباراة: ${e(card.player)} في د.${e(card.time||'؟')}؛ تفاصيل الواقعة الرقمية تبقى من Worker.`);}
  if(/injur|إصابة|مصاب/i.test(t)&&context.substitutions?.some(s=>s.injury))signals.push(`تغطية ${e(r.publisher)} تشير إلى إصابة، كما يسجل Worker تبديلًا موسومًا بالإصابة؛ لا نحدد تشخيصاً طبياً من ذلك.`);
  if(/penalt|ركلة جزاء/i.test(t)&&context.goals?.some(g=>g.penalty))signals.push(`تغطية ${e(r.publisher)} تشير إلى ركلة جزاء، ويتضمن سجل Worker هدفاً موسوماً بها.`);
 }
 const badge={official:'جهة رسمية',analysis:'تحليل متخصص',data:'بيانات',media:'تغطية صحفية'};
 const provider=String(match?.source??'');
 const providerName=/fotmob/i.test(provider)?'FotMob':provider;
 const matchId=String(match?.id??match?.matchId??match?.event_key??'');
 const rawLink=/^\d{1,12}$/.test(matchId)?`<li style="margin:8px 0"><a href="https://api.korova.dpdns.org/?type=details&amp;matchId=${matchId}" rel="noopener" style="color:#fbbf24">سجل بيانات المباراة — كوروفا</a><small style="display:block;color:#94a3b8">الإحصاءات والأحداث والتشكيلات بحسب الحقول المتاحة؛ قد يصحّح المزوّد البيانات بعد النشر.</small></li>`:'';
 const verifiedProviderPages={'5795521':'https://www.fotmob.com/matches/liverpool-vs-manchester-united/2ygkcb'};
 const providerUrl=String(match?.fotmob_url??match?.source_url??verifiedProviderPages[matchId]??'');
 const safeProviderUrl=/^https:\/\/([a-z0-9-]+\.)*fotmob\.com\//i.test(providerUrl)?providerUrl:'';
 let intro=sourceLookup.status==='missing_key'?'لم يُفعّل البحث الخارجي في هذا التشغيل؛ سياق الأحداث أعلاه مأخوذ من بيانات المواجهة في Worker ولا ننسبه إلى صفحات لم تُفتح.':sourceLookup.status==='not_run'?'لم يُشغّل البحث الخارجي؛ هذا العرض لا يثبت وجود تغطية خاصة بالمباراة أو عدمها.':sourceLookup.status==='search_failed'?'تعذّر البحث الخارجي في هذا التشغيل؛ لم نملأ الفراغ بمراجع عامة أو معلومات غير مؤكدة.':!results.length?`لم يُحضر في هذا التشغيل نص تحليلي خارجي كامل مطابق للمباراة؛ مصدر الأرقام المسجل في Worker هو ${providerName||'FotMob'}، لذلك لا نضيف مرجعاً خارجياً غير مطابق.`:'تعرض هذه اللوحة مصادر المباراة بحسب نوعها؛ التحليل المتخصص، والتغطية الصحفية، والبيانات ليست أنواعاً متكافئة من الأدلة.';
 const providerEntry=providerName?`<li style="margin:8px 0">${safeProviderUrl?`<a href="${e(safeProviderUrl)}" rel="nofollow noopener" style="color:#fbbf24">${e(providerName)}</a>`:`<b style="color:#fbbf24">${e(providerName)}</b>`}<small style="display:block;color:#94a3b8">مصدر الإحصاءات والأحداث المسجل في Worker</small></li>`:'';
 const foundEntries=results.map(r=>{const basis=r.matchBasis==='date'?'تاريخ ظاهر في العنوان/الرابط':r.matchBasis==='publication-date'?'تاريخ نشر قريب من المباراة':'تطابق غير محدد';const access=r.contentAvailable?'نص مستخرج من الصفحة':'مقتطف/بيانات وصفية فقط؛ لم يُستخرج نص كافٍ';return `<li style="margin:8px 0"><a href="${e(r.url)}" rel="nofollow noopener" style="color:#fbbf24">${e(r.publisher)} — ${e(r.title||'فتح المادة الأصلية')}</a><small style="display:block;color:#94a3b8">${e(r.publisher==='The Guardian'&&r.type==='analysis'?'تقرير صحفي يتضمن تحليلًا تكتيكيًا':badge[r.type]||'مصدر')} · ${e(basis)} · ${e(access)} ${r.date?`· ${e(r.date)}`:''}</small></li>`;}).join('');
 const entries=providerEntry+rawLink+foundEntries;
 const cross=signals.length?`<div style="margin-top:10px">${signals.map(s=>`<p style="margin:6px 0;line-height:1.8">${s}</p>`).join('')}</div>`:'';
 return `<div style="background:#0b1722;border:1px solid #233242;border-radius:10px;padding:13px;margin:16px 0"><b style="color:#38bdf8">🔎 مصادر تخص هذه المواجهة</b><p style="line-height:1.8">${e(intro)}</p>${entries?`<ul style="padding-right:20px">${entries}</ul>`:''}${cross}</div>`;
}

function referenceBlock(){
 const refs=[['FIFA Training Centre','https://www.fifatrainingcentre.com/'],['FIFA Technical Study Group','https://www.fifa.com/technical'],['UEFA Technical Reports','https://www.uefa.com/insideuefa/technical/'],['CAF','https://www.cafonline.com/'],['The Analyst / Opta','https://theanalyst.com/'],['StatsBomb','https://statsbomb.com/'],["Coaches’ Voice",'https://www.coachesvoice.com/'],['CIES Football Observatory','https://football-observatory.com/']];
 return `<details style="margin:24px 0;background:#0b1722;border:1px solid #233242;border-radius:10px;padding:12px;color:#cbd5e1"><summary style="cursor:pointer;color:#38bdf8;font-weight:700">مراجع منهجية للتعلّم والمقارنة — ليست مصادر أرقام هذه المباراة</summary><p style="line-height:1.8">لم تُنسب لهذه الجهات أرقام مباشرة أو قراءة منشورة عن هذه المواجهة. تُستخدم كمراجع عامة لمفاهيم التدريب والتحليل فقط؛ بيانات المباراة هنا من المصدر المسجل أدناه.</p><ul>${refs.map(([n,u])=>`<li><a href="${u}" rel="nofollow noopener" style="color:#fbbf24">${e(n)}</a></li>`).join('')}</ul></details>`;
}

function normalizeRestDefence(text){return String(text??'').replace(/الدفاع المرتد/gi,'التمركز الدفاعي أثناء الاستحواذ (Rest Defence)').replace(/\brest[\s-]*defen[cs]e\b/gi,'التمركز الدفاعي أثناء الاستحواذ (Rest Defence)');}

function renderNvidiaAnalysis(analysis, sourceLookup={}) {
 const allowed=new Map((Array.isArray(sourceLookup.results)?sourceLookup.results:[]).filter(r=>r.type==='analysis'&&r.contentAvailable).map(r=>[String(r.url||''),r]));
 const thesis=normalizeRestDefence(analysis?.thesis||'').trim();
 const sections=Array.isArray(analysis?.sections)?analysis.sections:[];
 if(!thesis||sections.length<3)return '';
 const cards=sections.map(section=>{
  const heading=String(section.heading||'').trim();
  const body=normalizeRestDefence(section.body||'').trim();
  const paragraphs=body.split(/\n{1,2}/).map(x=>x.trim()).filter(Boolean).map(x=>p(e(x))).join('');
  const citations=[...new Set((section.source_urls||[]).map(String))].filter(url=>allowed.has(url)).map(url=>{
   const source=allowed.get(url);
   return `<a href="${e(url)}" rel="nofollow noopener" style="color:#fbbf24">${e(source.publisher||source.title||'المصدر')}</a> <small>(نص تحليلي مستخرج)</small>`;
  });
  return `${h3(e(heading))}${paragraphs}${citations.length?`<p style="font-size:13px;color:#94a3b8">مادة الاستدلال: ${citations.join(' · ')}</p>`:''}`;
 }).join('');
 const caveats=(analysis.limitations||[]).map(x=>`<li>${e(x)}</li>`).join('');
 return `<div class="ktn-tactical-body" style="margin-top:20px"><h3 style="color:#e7aa20">قراءة تكتيكية مستندة إلى المادة المتاحة</h3>${p(e(thesis))}${cards}${caveats?`<h3 style="color:#e7aa20">حدود ما يمكن الجزم به</h3><ul style="line-height:1.9">${caveats}</ul>`:''}<p>أرقام المباراة والأحداث أعلاه من Worker. لا يظهر هنا كمادة استدلال تكتيكي إلا نص تحليلي مستخرج من مصدر طابق تاريخ هذه المباراة؛ وجود الإحالة لا يعني أن المصدر يثبت كل استنتاج.</p></div>`;
}
function editorialScores(sourceLookup={}, tacticalAnalysis=null, tacticalHtml=''){
 const results=Array.isArray(sourceLookup.results)?sourceLookup.results:[];
 const exact=results.filter(r=>['date','publication-date'].includes(r.matchBasis));
 const full=results.filter(r=>r.type==='analysis'&&r.contentAvailable===true&&['date','publication-date'].includes(r.matchBasis));
 const publishers=new Set(exact.map(r=>r.publisher).filter(Boolean));
 const sourceScore=Math.min(10,6+(exact.length?1:0)+(full.length?2:0)+(publishers.size>=2?1:0));
 const citedSections=(tacticalAnalysis?.sections||[]).filter(section=>(section.source_urls||[]).some(url=>full.some(source=>source.url===url))).length;
 let depthScore=2;
 if(full.length)depthScore=tacticalHtml&&citedSections>=1?6:4;
 if(tacticalHtml&&citedSections>=2)depthScore=7;
 return {sourceScore,depthScore,hasFullTacticalSource:full.length>0};
}
function editorialScoreBlock(scores){
 return `<div style="background:#111c29;border:1px solid #263647;border-radius:10px;padding:14px;margin:16px 0"><h3 style="color:#38bdf8;margin:0 0 10px">📊 تقييم المقال: التوثيق منفصل عن العمق</h3><p style="margin:6px 0"><b>توثيق المصادر ومطابقة المباراة: ${scores.sourceScore}/10</b></p><p style="margin:6px 0"><b>العمق التكتيكي المدعوم بالأدلة: ${scores.depthScore}/10</b></p><small style="display:block;color:#94a3b8;line-height:1.8">درجة التوثيق تقيس وضوح المصدر وتطابقه مع المباراة، ولا تعني تدقيقاً مستقلاً لكل رقم. درجة العمق ترتفع فقط عند توفر نص تحليلي كامل وإحالات مستخدمة؛ ولا تُمنح درجات العمق العالي من الإحصاءات وحدها.</small></div>`;
}
function reportClock(value){
 const m=String(value??'').match(/^\s*(\d{1,3})(?:\s*\+\s*(\d{1,2}))?['’′]?\s*$/);
 return m&&Number(m[1])>=1&&Number(m[1])<=120?{base:Number(m[1]),added:Number(m[2]||0)}:null;
}
function quickScorePath(a){
 const parse=value=>String(value??'').match(/^\s*(\d{1,2})\s*[-:–]\s*(\d{1,2})\s*$/)?.slice(1).map(Number);
 const final=parse(`${a.match.home_score??''}-${a.match.away_score??''}`);
 const rows=a.context.goals.map(g=>({...g,...reportClock(g.time)}));
 if(!final||!rows.length||rows.length!==final[0]+final[1]||rows.some(g=>g.base==null))return [];
 rows.sort((a,b)=>a.base-b.base||a.added-b.added);
 const path=[];let h=0,v=0;
 for(const g of rows){
  const pair=parse(g.score);if(!pair)return [];
  const side=pair[0]===h+1&&pair[1]===v?'home':pair[0]===h&&pair[1]===v+1?'away':'';
  if(!side||(!g.ownGoal&&g.side&&g.side!==side))return [];
  path.push({...g,credited:side,before:Math.sign(h-v),after:Math.sign(pair[0]-pair[1]),margin:pair[0]-pair[1]});[h,v]=pair;
 }
 return h===final[0]&&v===final[1]?path:[];
}
function quickStory(a,path,shootout){
 const m=a.match;
 const score=[m.home_score??m.homeScore,m.away_score??m.awayScore];
 const say=(text='',named=false)=>({text,named});
 if(!score.every(value=>/^\d{1,2}$/.test(String(value))))return say();
 const [h,v]=score.map(Number), sign=Math.sign(h-v);
 const side=sign>0?'home':'away', win=a[side], lose=a[sign>0?'away':'home'];
 const first=path[0],last=path.at(-1);
 const status=[m.status,m.status_text,m.status_ar].join(' ');
 if(shootout||[true,1,'1','true'].includes(m.aet)||/awarded|walkover|اداري|إداري|ملغ|cancel|aband/i.test(status))return say();
 if(!first)return say(h===0&&v===0?'انتهى اللقاء دون أهداف.':'');
 const addedAfterBreak=g=>g.base===90&&g.added>0;
 const when=g=>addedAfterBreak(g)?' في الوقت بدل الضائع':g.base>=85?' في الدقائق الأخيرة':g.base<=10?' في الدقائق الأولى':g.base<=45?' قبل الاستراحة':' بعد الاستراحة';
 if(path.length===1){
  if(last.player&&!last.ownGoal)return say(`حسم ${win} اللقاء أمام ${lose} بهدف ${last.player}${last.penalty?' من ركلة جزاء':''}${when(last)}.`,true);
  return say(`جاء الهدف الوحيد لصالح ${win}${when(last)}.`);
 }
 if(!sign){
  const leveller=a[last.credited],other=a[last.credited==='home'?'away':'home'];
  const leads=path.filter(g=>g.before===0&&g.after!==0);
  const level=path.filter(g=>g.after===0);
  if(leads.length>1&&leads.every(g=>g.credited===first.credited)&&level.every(g=>g.credited===last.credited)){
   const split=leads[0].base<=45&&leads.slice(1).some(g=>g.base>45);
   return say(split?`تقدّم ${other} قبل الاستراحة ثم استعاد التقدّم بعدها، وردّ ${leveller} بهدف التعادل في المرتين.`:`تقدّم ${other} أكثر من مرة، وردّ ${leveller} بهدف التعادل في كل مرة.`);
  }
  if(leads.some(g=>g.credited!==first.credited))return say(`تبادل ${a.home} و${a.away} التقدّم، وأدرك ${leveller} التعادل${when(last)}.`);
  return say(first.base<=45&&last.base<=45?`تقدّم ${other}، وردّ ${leveller} قبل الاستراحة. بقي التعادل قائمًا حتى النهاية.`:`تقدّم ${other}، ثم سجّل ${leveller} هدف التعادل${when(last)}.`);
 }
 const decisive=path.findLast(g=>g.before!==sign&&g.after===sign);
 const lastWinner=path.findLastIndex(g=>g.credited===side);
 const reply=path.slice(lastWinner+1);
 if(Math.abs(h-v)===1&&reply.length&&path[lastWinner].margin*sign>1){
  const finish=reply.every(addedAfterBreak)?' في الوقت بدل الضائع':reply.every(g=>g.base>=85)?' في الدقائق الأخيرة':'';
  return say(`${win} بنى تقدّمًا مريحًا، ثم قلّص ${lose} الفارق${finish} من دون أن يدرك التعادل.`);
 }
 if(path.some(g=>g.after===-sign))return say(`تقدّم ${lose}، لكن ${win} أدرك التعادل ثم سجّل هدف الحسم${when(decisive)}.`);
 if(path.indexOf(decisive)>0)return say(`أدرك ${lose} التعادل، ثم استعاد ${win} التقدّم${when(decisive)} وحافظ عليه حتى النهاية.`);
 if(Math.min(h,v)===0){
  if(first.base<=45&&last.base>45)return say(`تقدّم ${win} قبل الاستراحة ووسّع الفارق بعدها، من دون أن يسجّل ${lose}.`);
  if(first.base>45)return say(`بقي التعادل دون أهداف قائمًا حتى الاستراحة، ثم سجّل ${win} أهداف الفوز أمام ${lose}.`);
  return say(`سجّل ${win} أهدافه قبل الاستراحة، ولم يسجّل ${lose} حتى النهاية.`);
 }
 return say(reply.length?`افتتح ${win} التسجيل، وردّ ${lose}${when(last)} من دون أن يلحق به.`:`افتتح ${win} التسجيل وسجّل آخر أهداف اللقاء${when(last)}.`);
}
const reportParagraph=text=>`<p class="ktn-report-copy" style="margin:0 0 14px;line-height:1.95">${e(text)}</p>`;
function eventPeriod(g){return g.base<=45?0:g.base<=90?1:2;}
function reportTime(g){
 if(g.added&&g.base===45)return 'في الوقت بدل الضائع من الشوط الأول';
 if(g.added&&g.base===90)return 'في الوقت بدل الضائع من الشوط الثاني';
 if(g.base>90)return 'في الوقت الإضافي';
 if(g.base<=10)return 'في مستهلّ اللقاء';
 if(g.base<=45)return g.base>=40?'قبيل الاستراحة':'';
 if(g.base<=52)return 'مع بداية الشوط الثاني';
 return g.base>=85?'قرب النهاية':'';
}
function reportStrike(a,g){
 if(!g.player||g.penalty||g.ownGoal)return '';
 const m=a.match,top=m.potm,id=m[`${g.credited}_team_key`];
 if(!/^fotmob$/i.test(String(m.source))||!id||!top?.id||!Array.isArray(top.shotmap)||top.name?.fullName!==g.player||String(top.teamId)!==String(id))return '';
 const matching=top.shotmap.filter(x=>String(x.playerId)===String(top.id)&&String(x.teamId)===String(id)&&x.playerName===g.player&&Number(x.min)===g.base&&Number(x.minAdded||0)===g.added&&x.isOwnGoal===false&&/^(?:goal|غوال|هدف)$/i.test(x.eventType));
 if(matching.length!==1)return '';
 const x=matching[0];
 const type={header:'بضربة رأس',هيادير:'بضربة رأس',leftfoot:'بتسديدة بالقدم اليسرى',ليفتفوت:'بتسديدة بالقدم اليسرى',rightfoot:'بتسديدة بالقدم اليمنى',ريغتفوت:'بتسديدة بالقدم اليمنى'}[String(x.shotType??'').toLowerCase()];
 const place=x.isFromInsideBox===true?'من داخل المنطقة':x.isFromInsideBox===false?'من خارج المنطقة':'';
 return [type,place].filter(Boolean).join(' ');
}
function reportGoal(a,g,index){
 const team=a[g.credited];
 const subject=g.player||team;
 const when=reportTime(g),timing=when?` ${when}`:'';
 if(g.ownGoal)return g.player?`وجاء هدف لصالح ${team}${timing} بعدما سجّل ${g.player} في مرماه.`:`وجاء هدف عكسي لصالح ${team}${timing}.`;
 if(!g.player&&index!==0)return `وجاء هدف لصالح ${team}${timing}.`;
 const technique=reportStrike(a,g);
 const route=g.penalty?' من ركلة جزاء':[technique,g.assist&&g.assist!==subject?`بصناعة ${g.assist}`:''].filter(Boolean).map(x=>` ${x}`).join('');
 if(!index)return `افتتح ${subject} التسجيل${g.player?` لصالح ${team}`:''}${route}${timing}.`;
 const action=!g.after?`أعاد ${subject} ${team} إلى التعادل`:!g.before?`وضع ${subject} ${team} في المقدّمة`:
  Math.sign(g.margin)===(g.credited==='home'?1:-1)?`وسّع ${subject} تقدّم ${team}`:`قلّص ${subject} الفارق لصالح ${team}`;
 return `${action}${route}${timing}.`;
}

function reportTimeline(a,path,story){
 if(!path.length)return '';
 if(story.named){
  const goal=path[0],opp=a[goal.credited==='home'?'away':'home'];
  const setup=[goal.assist&&!goal.penalty&&goal.assist!==goal.player?`صنع ${goal.assist} هدف الفوز.`:'',reportStrike(a,goal)?`وجاء الهدف ${reportStrike(a,goal)}.`:''].filter(Boolean).join(' ');
  const half=eventPeriod(goal)===1?`مرّ الشوط الأول من دون أهداف. ${setup} ولم يدرك ${opp} التعادل بعد هدف ${a[goal.credited]}.`:setup;
  return half.trim()?reportParagraph(half.replace(/\s+/g,' ').trim()):'';
 }
 const groups=new Map([0,1,2].map(half=>[half,path.filter(g=>eventPeriod(g)===half)]).filter(([,items])=>items.length));
 const headings=['قبل الاستراحة','بعد الاستراحة','في الوقت الإضافي'];
 const halfTime=groups.get(0)?.at(-1);
 return [...groups].map(([period,items])=>{
  const clauses=[];
  for(let i=0;i<items.length;i++){
   const g=items[i],next=items[i+1];
   const twins=Boolean(g.player&&next?.player===g.player&&g.credited===next.credited&&!g.ownGoal&&!next.ownGoal&&g.after&&next.after&&g.base===90&&g.added&&next.base===90&&next.added&&g.after!== (g.credited==='home'?1:-1));
   if(twins){
    const detail=x=>x.penalty?'من ركلة جزاء':x.assist&&x.assist!==x.player?`بصناعة ${x.assist}`:'';
    const first=detail(g),second=detail(next);
    clauses.push(`سجّل ${g.player} هدفَي ${a[g.credited]} في الوقت بدل الضائع من الشوط الثاني${first&&second&&first!==second?`، الأول ${first} والثاني ${second}`:first&&second?`، كلاهما ${first}`:first?`، وكان الأول ${first}`:second?`، وكان الثاني ${second}`:''}.`);
    i++;continue;
   }
   clauses.push(reportGoal(a,g,path.indexOf(g)));
  }
  const content=clauses.join(' ');
  const close=period===0&&groups.has(1)&&halfTime?(!halfTime.after?' ودخل الفريقان الاستراحة على التعادل.':` وأنهى ${a[halfTime.after>0?'home':'away']} الشوط الأول متقدّمًا.`):'';
  const restart=period===1?reportRestart(a,path):'';
  return `<h3 style="font-size:1.03em;color:#7dd3fc;margin:16px 0 4px">${headings[period]}</h3>${restart?reportParagraph(restart):''}${reportParagraph(content+close)}`;
 }).join('');
}
function reportRestart(a,path){
 const goal=path.find(g=>g.base>45&&g.base<=55);
 if(!goal||!path.some(g=>g.base<=45))return '';
 const changes=a.context.substitutions.filter(s=>s.side&&s.in&&s.out&&String(s.time).trim()==='46'&&goal.base>46);
 if(!changes.length)return '';
 const h=changes.find(s=>s.side==='home'),v=changes.find(s=>s.side==='away');
 const s=h||v;
 const entry=h&&v?`عند استئناف اللعب، دخل ${h.in} بدلًا من ${h.out} مع ${a.home}، وأشرك ${a.away} ${v.in} مكان ${v.out}.`:`عند استئناف اللعب، أشرك ${a[s.side]} ${s.in} بدلًا من ${s.out}.`;
 return `${entry} وبعد ${h&&v?'هذين التبديلين':'هذا التبديل'}، جاء أول أهداف الشوط الثاني لصالح ${a[goal.credited]}.`;
}
function reportBench(a,path,goalless){
 const changes=a.context.substitutions.map(s=>({...s,clock:reportClock(s.time)})).filter(s=>s.clock&&s.clock.base<=90&&s.side&&s.in&&s.out);
 const involvement=path.filter(g=>!g.ownGoal).flatMap(g=>changes.filter(s=>s.side===g.credited&&(s.in===g.player||(!g.penalty&&s.in===g.assist))&&(s.clock.base<g.base||(s.clock.base===g.base&&s.clock.added<g.added))).map(s=>({s,g}))).at(-1);
 if(involvement){
  const {s,g}=involvement;
  if(path.length===1&&s.in===g.assist)return `وكان ${s.in} قد دخل مكان ${s.out} قبل أن يصنع هدف الحسم.`;
  const contribution=s.in===g.player?'سجّل هدفًا في اللقاء':`صنع الهدف الذي سجّله ${g.player}`;
  return `دخل ${s.in} مكان ${s.out} مع ${a[s.side]}، ثم ${contribution}.`;
 }
 const injury=changes.find(s=>s.injury===true);
 if(injury)return `غادر ${injury.out} مصابًا، ودخل ${injury.in} بدلًا منه مع ${a[injury.side]}.`;
 if(!goalless)return '';
 const h=changes.find(s=>s.side==='home'&&s.clock.base>45),v=changes.find(s=>s.side==='away'&&s.clock.base>45);
 if(h&&v)return `في الشوط الثاني، أشرك ${a.home} ${h.in} بدلًا من ${h.out}، ودفع ${a.away} بـ${v.in} مكان ${v.out}. وبقيت النتيجة بلا أهداف بعد التغييرات.`;
 return '';
}
const reportClean=value=>String(value??'').replace(/^[^\p{L}]+/u,'').trim();
function reportHighlight(a,path){
 const m=a.match, top=m.potm, selected=m.player_of_the_match;
 if(!/^fotmob$/i.test(String(m.source))||top?.rating?.isTop?.isMatchFinished!==true||top?.rating?.isTop?.isTopRating!==true||!selected?.name||selected.name!==top.name?.fullName)return '';
 const side=selected.team===a.home?'home':selected.team===a.away?'away':'';
 const teamId=side?m[`${side}_team_key`]:null;
 if(!teamId||!top.id||String(top.teamId)!==String(teamId))return '';
 const bothZero=[m.home_score,m.away_score].every(x=>/^0+$/.test(String(x)));
 if(bothZero&&(/^(?:goalkeeper|keeper|كيبير)$/i.test(String(top.role)))){
  const start=teamPlayers(m,side).find(p=>p.name===selected.name&&/^(?:GK|G|GOALKEEPER|حارس)$/.test(p.position));
  return start?`نال ${selected.name}، حارس ${a[side]}، أعلى تقييم لدى فوت موب في هذا التعادل، من دون أن تهتز شباك فريقه.`:`اختار فوت موب ${selected.name} من ${a[side]} صاحب أعلى تقييم في المباراة.`;
 }
 const saved=(Array.isArray(top.shotmap)?top.shotmap:[]).map(x=>({...x,clock:reportClock(x.minAdded?`${x.min}+${x.minAdded}`:x.min)})).findLast(x=>x.clock&&String(x.playerId)===String(top.id)&&String(x.teamId)===String(teamId)&&x.isBlocked===false&&x.isOnTarget===true&&x.keeperId&&/^(?:attemptsaved|اتتيمبتسافيد)$/i.test(x.eventType));
 if(!saved||!path.length)return '';
 const other=a[side==='home'?'away':'home'];
 const time=reportTime(saved.clock)|| (saved.clock.base<=45?'في الشوط الأول':'في الشوط الثاني');
 return `وبحسب سجل فوت موب، تصدّى حارس ${other} لمحاولة من ${selected.name} ${time}.`;
}
function reportPrevious(a){
 const m=a.match,h=String(m.home_team_key||''),v=String(m.away_team_key||''),league=reportClean(m.league_name??m.league);
 if(!h||!v||h===v||!league||!/^\d{4}-\d{2}-\d{2}$/.test(String(m.date)))return '';
 const rows=(Array.isArray(m.h2h)?m.h2h:[]).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(String(x?.d))&&x.d<m.date&&reportClean(x.lg)===league&&((String(x.hid)===h&&String(x.aid)===v)||(String(x.hid)===v&&String(x.aid)===h))).sort((l,r)=>r.d.localeCompare(l.d));
 const prior=rows[0],age=prior?(Date.parse(m.date)-Date.parse(prior.d))/86400000:NaN;
 if(!Number.isFinite(age)||age>365)return '';
 const score=String(prior.s??'').match(/^\s*(\d{1,2})\s*[-:–]\s*(\d{1,2})\s*$/);
 const result=[m.home_score,m.away_score];
 if(!score||!result.every(x=>/^\d{1,2}$/.test(String(x))))return '';
 const prev=Math.sign(Number(score[1])-Number(score[2]))*(String(prior.hid)===h?1:-1);
 const cur=Math.sign(Number(result[0])-Number(result[1]));
 if(prev===cur)return '';
 if(!prev)return `وكان لقاء الفريقين السابق في المسابقة نفسها قد انتهى بالتعادل، بخلاف هذه المواجهة التي حسمها ${a[cur>0?'home':'away']}.`;
 const then=a[prev>0?'home':'away'];
 if(!cur)return `وبخلاف مواجهتهما السابقة في المسابقة نفسها، حين فاز ${then}، لم يخرج أيٌّ من الطرفين فائزًا هذه المرة.`;
 return `وفي اللقاء السابق بين الفريقين في المسابقة نفسها، فاز ${then}؛ هذه المرة حسم ${a[cur>0?'home':'away']} المواجهة لصالحه.`;
}
function quickReadingLinks(sourceLookup){
 const links=new Map();
 for(const r of (Array.isArray(sourceLookup?.results)?sourceLookup.results:[])){
  if(!['date','publication-date'].includes(r.matchBasis))continue;
  try{const u=new URL(r.url),trusted=domainInfo(u.href);if(u.protocol!=='https:'||u.username||u.password||!trusted||(/^\/(?:index\.(?:html?|php)\/?)?$/i.test(u.pathname)))continue;
  u.hash='';links.set(u.href,trusted.source.name);if(links.size>=2)break;}catch{}
 }
 return links.size?`<p style="margin:8px 0 0"><small>مواد مرتبطة بالمواجهة: ${[...links].map(([url,name])=>`<a href="${e(url)}" rel="noopener" style="color:#7dd3fc">${e(name)}</a>`).join(' · ')}</small></p>`:'';
}
function renderQuickReport(a,id,score,sourceLookup){
 const m=a.match,{home,away}=a;
 const labels={home,away,'':'مسجلو الأهداف'};
 const bySide={home:new Map(),away:new Map(),'':new Map()};
 const path=quickScorePath(a);
 const shootout=String(m.penalty_score||m.penalty_result||'').match(/^\s*(\d+)\s*[-:–]\s*(\d+)\s*$/);
 const hasShootout=shootout&&Number(shootout[1])!==Number(shootout[2]);
 const story=quickStory(a,path,hasShootout);
 for(const goal of (path.length?path:a.context.goals)){
  if(!goal.player)continue;
  const names=bySide[goal.credited || (goal.ownGoal?'':goal.side)]||bySide[''];
  const tags=names.get(goal.player)||new Set();
  if(goal.ownGoal)tags.add('هدف عكسي');else if(goal.penalty)tags.add('من ركلة جزاء');
  names.set(goal.player,tags);
 }
 const scorers=Object.entries(bySide).filter(([,names])=>names.size).map(([side,names])=>{
  const list=[...names].map(([name,tags])=>`${e(name)}${tags.size?` (${[...tags].map(e).join('، ')})`:''}`).join('، ');
  return `<b>${e(labels[side])}:</b> ${list}`;
 });
 const total=Number(m.home_score??m.homeScore)+Number(m.away_score??m.awayScore);
 const goalLine=story.named?'':scorers.length?`<p style="margin:8px 0"><strong>الأهداف:</strong> ${scorers.join('؛ ')}.</p>`:total>0?'<p style="margin:8px 0">أسماء مسجّلي الأهداف غير متاحة في السجل.</p>':'';
 const moments=a.context.redCards.map(x=>{
  if(!x.player)return 'بطاقة حمراء مسجّلة من دون اسم';
  const t=reportClock(x.time),first=path[0];
  const before=first&&t&&(t.base<first.base||(t.base===first.base&&t.added<first.added));
  const team=x.side==='home'?home:x.side==='away'?away:'';
  return `طُرد ${x.player}${team?` من ${team}`:''}${before?' قبل افتتاح التسجيل':''}`;
 });
 for(const v of normalizedVarEvents(m)){
  const detail=`${v.kind} ${v.info} ${v.assistText} ${v.explicitLabel}`;
  const who=v.player?` — ${v.player}`:'';
  const t=reportClock(v.time),when=t?` ${reportTime(t)|| (t.base<=45?'في الشوط الأول':'في الشوط الثاني')}`:'';
  if(/missed|ضائع|ضايع|أهدر/i.test(detail)){moments.push(`ركلة جزاء ضائعة${who}${when}`);continue;}
  if(/off.?side|تسلل/i.test(detail)){moments.push(`قرار تسلّل بعد مراجعة تقنية الفيديو${who}${when}`);continue;}
  if(/cancel|disallow|ملغ|إلغاء/i.test(detail)){const subject=/هدف|goal/i.test(detail)?'هدف':/جزاء|penalt/i.test(detail)?'قرار ركلة جزاء':'';if(subject){moments.push(`إلغاء ${subject} بعد مراجعة تقنية الفيديو${who}${when}`);continue;}}
  if(/red|حمر|طرد/i.test(detail)){moments.push(`بطاقة حمراء بعد مراجعة تقنية الفيديو${who}${when}`);continue;}
  moments.push(`مراجعة تقنية الفيديو${/جزاء|penalt/i.test(detail)?' لركلة جزاء':''}${who}${when}`);
 }
 if(hasShootout)moments.unshift(`حسم ${Number(shootout[1])>Number(shootout[2])?home:away} المواجهة بركلات الترجيح`);
 const league=reportClean(m.league_name??m.league);
 const rawVenue=String(m.venue??m.stadium??'').trim();
 const venue=/^(?:ستاد|ملعب) دو 5 جويلليت 1962$/.test(rawVenue)?'ملعب الخامس من يوليو':/\d/.test(rawVenue)?'':rawVenue;
 const facts=[league,venue].filter(Boolean).join(' · ');
 const context=venue&&league?`أُقيمت المواجهة ضمن ${league} على ${venue}.`:'';
 const timeline=reportTimeline(a,path,story);
 const bench=reportBench(a,path,total===0&&!hasShootout&&Boolean(story.text));
 const extra=[bench,reportHighlight(a,path)].filter(Boolean).join(' ');
 const previous=!hasShootout&&Boolean(story.text)?reportPrevious(a):'';
 const incidents=moments.length?`<h3 style="font-size:1.03em;color:#7dd3fc;margin:16px 0 4px">أبرز الأحداث</h3>${reportParagraph([...new Set(moments)].join('. ')+'.')}`:'';
 const provider=/fotmob/i.test(String(m.source||''))?'FotMob':(m.source||'مزود غير محدد');
 const rawLink=/^\d{1,12}$/.test(id)?` · <a href="https://api.korova.dpdns.org/?type=details&amp;matchId=${id}" rel="noopener" style="color:#7dd3fc">السجل</a>`:'';
 return `<div style="background:#09121d;color:#e2e8f0;padding:18px;border-radius:12px;line-height:1.85" dir="rtl"><p style="margin:0 0 10px;font-size:1.2em"><strong>${e(home)} <bdi dir="ltr">${e(score)}</bdi> ${e(away)}</strong></p>${facts&&!(story.text&&context)?`<p style="margin:0 0 14px;color:#a9b8c9"><small>${e(facts)}</small></p>`:''}${story.text?reportParagraph(`${story.text}${context?` ${context}`:''}`):''}${timeline||goalLine}${incidents}${extra?reportParagraph(extra):''}${previous?reportParagraph(previous):''}<p style="margin:10px 0 0"><a href="https://korovasa.blogspot.com/p/matches.html?m=${e(encodeURIComponent(id))}" style="color:#7dd3fc">بطاقة المباراة الكاملة</a> · <small>مصدر بيانات المباراة: <b>${e(provider)}</b> عبر KOROVA Worker${rawLink}</small></p>${quickReadingLinks(sourceLookup)}</div>`;
}
export function renderTacticalArticle(input, {sourceLookup={status:'not_run',results:[]},tacticalAnalysis=null}={}) {
 const a=analyzeTacticalMatch(input); const m=a.match; const id=String(m.id ?? m.matchId ?? m.event_key ?? '');
 if(!id) throw new Error('matchId is required to preserve tactical de-duplication markers');
 const score=String(m.home_score ?? m.homeScore ?? '—')+' - '+String(m.away_score ?? m.awayScore ?? '—');
 const candidateTactical=tacticalAnalysis?renderNvidiaAnalysis(tacticalAnalysis,sourceLookup):'';
 const scores=editorialScores(sourceLookup,tacticalAnalysis,candidateTactical);
 const isTactical=Boolean(scores.hasFullTacticalSource&&candidateTactical&&scores.depthScore>=6);
 const markers=`<!-- KOROVA_TACTICS_ENGINE:v1 --><!-- korova-match:${e(id)} --><!-- KOROVA_TACTICS_MATCH_ID:${e(id)};STATS_SOURCE:Worker%20%D8%A7%D9%84%D9%85%D9%88%D9%82%D8%B9 -->`;
 if(!isTactical){
  const title=`${a.home} ${score} ${a.away} | تقرير سريع للمباراة`;
  const content=`${markers}<!-- KOROVA_QUICK_REPORT:brief-v1 --><div class="ktn-news ktn-match-report" dir="rtl" style="font-family:Cairo,Tahoma,Arial,sans-serif">${renderQuickReport(a,id,score,sourceLookup)}</div>`;
  return {id,title,content,labels:['تقرير-مباراة'],description:`تقرير نتيجة مباراة ${a.home} و${a.away}.`,articleType:'quick-report',scores,analysis:a};
 }
 const tacticalBody=candidateTactical;
 const contextLines=a.context.lines.map(x=>card(e(x))).join('');
 const matchSources=matchSourceBlock(sourceLookup,a.context,m);
 const extras=isTactical?`<h3 style="color:#e7aa20">📋 التشكيل والتمركز الأساسي لكلا الفريقين</h3><div>${pitchSvg(m)}</div><p style="font-size:12px;color:#94a3b8">رسم تقريبي للتشكيل الأساسي، وليس إحداثيات تمركز فعلية.</p><div style="background:#111c29;border:1px solid #263647;border-radius:12px;padding:14px;margin:18px 0"><h3 style="color:#e7aa20;margin:0 0 10px">📍 ظروف المباراة وسياقها الخاص</h3>${contextLines}</div>`:'';
 const metadata=[m.league_name??m.league,m.date,isTactical?(m.venue??m.stadium):null].filter(x=>String(x??'').trim()).map(e).join(' · ');
 const body=`<div style="background:#09121d;color:#e2e8f0;padding:18px;border-radius:12px" dir="rtl">${scoreSvg(a,{isTactical})}<div style="background:#111c29;border:1px solid #263647;border-radius:12px;padding:16px;margin:18px 0"><b>${e(a.home)}</b> <span dir="ltr" style="direction:ltr;unicode-bidi:isolate;display:inline-block">${e(score)}</span> <b>${e(a.away)}</b><br><small>${metadata}</small><p>مصدر بيانات المباراة: <b>${e(/fotmob/i.test(String(m.source||''))?'FotMob':(m.source||'مزود غير محدد'))}</b> عبر KOROVA Worker</p>${statGrid(m)}</div><a href="https://korovasa.blogspot.com/p/matches.html?m=${e(id)}" style="display:inline-flex;align-items:center;gap:8px;background:#38bdf8;color:#08131f;font-weight:800;font-size:15px;padding:10px 20px;border-radius:999px;text-decoration:none;margin:4px 0 18px">⚽ بطاقة المباراة الكاملة — التشكيلات والأحداث والمواجهات والترتيب ↗</a>${extras}${tacticalBody}${matchSources}${isTactical?referenceBlock():''}<div style="border-top:1px solid #233242;padding-top:14px;margin-top:24px;color:#94a3b8;font-size:13px">✍️ حرره: <b>فريق التحليل التكتيكي</b> — موقع كوروفا سبور</div></div>`;
 const title=isTactical?`${a.home} ${score} ${a.away} | قراءة تكتيكية للمباراة`:`${a.home} ${score} ${a.away} | تقرير سريع للمباراة`;
 const content=`${markers}<div class="ktn-news ktn-tactical-article" dir="rtl">${body}</div>`;
 return {id,title,content,labels:[isTactical?'تحليل-تكتيكي':'تقرير-مباراة'],description:isTactical?`قراءة تكتيكية لمواجهة ${a.home} و${a.away}، مستندة إلى نص تحليلي مطابق مع بيان حدود الأدلة.`:`تقرير سريع لمواجهة ${a.home} و${a.away} مبني على بيانات Worker؛ لا يتوفر نص تحليلي كامل في هذا التشغيل.`,articleType:isTactical?'tactical':'quick-report',scores,analysis:a};
}
export { pitchSvg, scoreSvg, statGrid };
