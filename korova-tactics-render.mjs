import { analyzeTacticalMatch, fmt, teamPlayers, form, goals, coachEvents, statValue } from './korova-tactics-engine.mjs';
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
function renderQuickReport(a, goalsList, hasUncitedFullText=false){
 const providerRaw=String(a?.match?.source||a?.match?.provider||'').toLowerCase();const providerName=/fotmob/.test(providerRaw)?'FotMob':(providerRaw?a.match.source:'مزود غير محدد');
 const formations=`التشكيلان حسب مزود البيانات (${e(providerName)}): ${e(a.formation.h||'غير متاح')} ل${e(a.home)} و${e(a.formation.a||'غير متاح')} ل${e(a.away)}. ملاحظة دقة: تشكيلات المزود قد تتعارض مع البيان الرسمي للنادي/المدرب؛ راجِع التقرير الرسمي عند التعارض، ولا تعتمد هذه السطور وحدها كدليل.`;
 const stats=[a.phases.home,a.phases.away].map(x=>`<li>${e(x.reading)}</li>`).join('');
 const events=a.context.lines.map(x=>`<li>${e(x)}</li>`).join('');
 return `<div class="ktn-match-report" style="margin-top:20px"><h3 style="color:#e7aa20">تقرير سريع: أرقام وأحداث المباراة</h3><p style="line-height:2">${hasUncitedFullText?'لم تُستخدم إحالة موثقة إلى النص التحليلي الكامل في صياغة هذا التشغيل؛ لذلك لا نقدمه كتحليل تكتيكي.':'لم يتوفر في هذا التشغيل نص تحليلي كامل مطابق للمباراة؛ لذلك هذا تقرير إحصائي لا تحليل تكتيكي.'} لا نستنتج منه شكل الضغط أو استغلال المساحات أو نية المدرب.</p><p style="line-height:2"><b>${e(a.home)} ${e(String(a.match.home_score??'—'))} - ${e(String(a.match.away_score??'—'))} ${e(a.away)}</b>. تسلسل الأهداف المسجل: ${goalsList}</p><p style="line-height:2">${formations}</p><h4 style="color:#e7aa20">مؤشرات المباراة كما وردت في البيانات</h4><ul style="line-height:1.9">${stats}</ul><h4 style="color:#e7aa20">السياق الزمني للأحداث</h4><ul style="line-height:1.9">${events}</ul><p style="line-height:1.9">الأرقام تصف ما سُجل، لكنها وحدها لا تفسر لماذا حدث التفوق أو كيف صُنعت الفرص. يلزم نص تحليل كامل أو مشاهدة لقطات/بيانات مكانية قبل نشر استنتاج تكتيكي.</p></div>`;
}
export function renderTacticalArticle(input, {sourceLookup={status:'not_run',results:[]},tacticalAnalysis=null}={}) {
 const a=analyzeTacticalMatch(input); const m=a.match; const id=String(m.id ?? m.matchId ?? m.event_key ?? '');
 if(!id) throw new Error('matchId is required to preserve tactical de-duplication markers');
 const score=String(m.home_score ?? m.homeScore ?? '—')+' - '+String(m.away_score ?? m.awayScore ?? '—');
 const goalsList=a.context.goals.map(g=>`${g.time ? `د.${e(g.time)}: ` : ''}${e(g.player)}${g.assist ? ` (صناعة: ${e(g.assist)})`:''}${g.penalty?' — ركلة جزاء':''}${g.ownGoal?' — هدف عكسي':''}${g.score?` (${e(g.score)})`:''}`).join('؛ ') || 'لا تتوفر قائمة أهداف مفصلة في الاستجابة.';
 const phaseLines=[[a.home,a.phases.home],[a.away,a.phases.away]].map(([label,x])=>card(`<b>${label}:</b> ${e(x.reading)}${x.signals.length?`<br><small>المؤشرات المسجلة: ${e(x.signals.join('؛ '))}</small>`:''}`)).join('');
 const roleLines=[a.roles.home,a.roles.away].map(x=>card(`<b>${e(x.summary)}</b> ${x.notes.map(e).join(' ') || 'لا توجد تقييمات موثقة كافية لربط الأدوار بالأداء.'}`)).join('');
 const coachLines=a.coaching.map(x=>card(e(x))).join('');
 const contextLines=a.context.lines.map(x=>card(e(x))).join('');
 const matchSources=matchSourceBlock(sourceLookup,a.context,m);
 const candidateTactical=tacticalAnalysis?renderNvidiaAnalysis(tacticalAnalysis,sourceLookup):'';
 const scores=editorialScores(sourceLookup,tacticalAnalysis,candidateTactical);
 const isTactical=Boolean(scores.hasFullTacticalSource&&candidateTactical&&scores.depthScore>=6);
 const tacticalBody=isTactical?candidateTactical:renderQuickReport(a,goalsList,scores.hasFullTacticalSource);
  const scoredBody=tacticalBody;
 const body=`<div style="background:#09121d;color:#e2e8f0;padding:18px;border-radius:12px" dir="rtl">${scoreSvg(a,{isTactical})}<div style="background:#111c29;border:1px solid #263647;border-radius:12px;padding:16px;margin:18px 0"><b>${e(a.home)}</b> <span dir="ltr" style="direction:ltr;unicode-bidi:isolate;display:inline-block">${e(score)}</span> <b>${e(a.away)}</b><br><small>${e(m.league_name ?? m.league ?? '')} · ${e(m.date ?? '')} · ${e(m.venue ?? m.stadium ?? '')}</small><p>مصدر بيانات المباراة: <b>${e(/fotmob/i.test(String(m.source||''))?'FotMob':(m.source||'مزود غير محدد'))}</b> عبر KOROVA Worker</p>${statGrid(m)}</div><a href="https://korovasa.blogspot.com/p/matches.html?m=${e(id)}" style="display:inline-flex;align-items:center;gap:8px;background:#38bdf8;color:#08131f;font-weight:800;font-size:15px;padding:10px 20px;border-radius:999px;text-decoration:none;margin:4px 0 18px">⚽ بطاقة المباراة الكاملة — التشكيلات والأحداث والمواجهات والترتيب ↗</a><h3 style="color:#e7aa20">📋 التشكيل والتمركز الأساسي لكلا الفريقين</h3><div>${pitchSvg(m)}</div><p style="font-size:12px;color:#94a3b8">ملاحظة: اللوحة تمثيل تقريبي للتشكيل الأساسي المنشور، ولا تدّعي امتلاك إحداثيات تمركز فعلية.</p><div style="background:#111c29;border:1px solid #263647;border-radius:12px;padding:14px;margin:18px 0"><h3 style="color:#e7aa20;margin:0 0 10px">📍 ظروف المباراة وسياقها الخاص</h3>${contextLines}</div>${matchSources}${scoredBody}${referenceBlock()}<div style="border-top:1px solid #233242;padding-top:14px;margin-top:24px;color:#94a3b8;font-size:13px">✍️ حرره: <b>فريق التحليل التكتيكي</b> — موقع كوروفا سبور</div></div>`;
 const title=isTactical?`${a.home} ${score} ${a.away} | قراءة تكتيكية للمباراة`:`${a.home} ${score} ${a.away} | تقرير سريع للمباراة`;
 const content=`<!-- KOROVA_TACTICS_ENGINE:v1 --><!-- korova-match:${e(id)} --><!-- KOROVA_TACTICS_MATCH_ID:${e(id)};STATS_SOURCE:Worker%20%D8%A7%D9%84%D9%85%D9%88%D9%82%D8%B9 --><div class="ktn-news ${isTactical?'ktn-tactical-article':'ktn-match-report'}" dir="rtl">${body}</div>`;
 return {id,title,content,labels:[isTactical?'تحليل-تكتيكي':'تقرير-مباراة'],description:isTactical?`قراءة تكتيكية لمواجهة ${a.home} و${a.away}، مستندة إلى نص تحليلي مطابق مع بيان حدود الأدلة.`:`تقرير سريع لمواجهة ${a.home} و${a.away} مبني على بيانات Worker؛ لا يتوفر نص تحليلي كامل في هذا التشغيل.`,articleType:isTactical?'tactical':'quick-report',scores,analysis:a};
}
export { pitchSvg, scoreSvg, statGrid };
