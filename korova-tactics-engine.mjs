/* KOROVA TACTICS — deterministic match reading. No invented tracking data or external live stats. */
const norm = s => String(s ?? '').toLowerCase().replace(/[\s_-]+/g, ' ').trim();
const asNumber = value => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const m = String(value ?? '').replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
};
export function statValue(match, names, side) {
  const wanted = (Array.isArray(names) ? names : [names]).map(norm);
  const rows = match?.statistics ?? match?.stats ?? [];
  for (const row of rows) {
    const label = norm(row.type_en ?? row.type ?? row.name ?? row.label);
    if (!wanted.some(n => label === n || label.includes(n))) continue;
    const raw = row[side] ?? row[`${side}_value`] ?? row.values?.[side];
    return asNumber(raw);
  }
  return null;
}
const text = v => (v == null || v === '' ? '' : String(v).trim());
const clamp = n => Math.max(0, Math.min(100, n));
const has = (m, labels, side) => statValue(m, labels, side);
const fmt = n => n == null ? 'غير متاح' : Number.isInteger(n) ? String(n) : n.toFixed(2);
function sideName(m, side) { return text(m?.[side] ?? m?.[`${side}_team`]?.name ?? (side === 'home' ? 'الفريق الأول' : 'الفريق الثاني')); }
function form(m, side) { return text(m?.[`${side}_formation`] ?? m?.lineups?.[`${side}_team`]?.formation); }
function lineup(m, side) {
  const root = m?.lineups?.[`${side}_team`] ?? m?.[`${side}_team`]?.lineup ?? {};
  const rows = root.starting_lineups ?? root.starting ?? m?.[`${side}_lineup`] ?? [];
  return Array.isArray(rows) ? rows : [];
}
function nameOf(p) { return text(p?.player ?? p?.name ?? p?.player_name ?? p?.title); }
function roleOf(p) { return text(p?.player_position ?? p?.position ?? p?.role).toUpperCase(); }
function ratingOf(p) { return asNumber(p?.rating); }
function teamPlayers(m, side) { return lineup(m, side).map(p => ({ name: nameOf(p), number: asNumber(p.player_number ?? p.number), position: roleOf(p), rating: ratingOf(p) })).filter(p => p.name); }
function events(m, key) { const v = m?.[key]; return Array.isArray(v) ? v : []; }
function goals(m) { return events(m, 'goalscorers'); }
function subs(m) { return events(m, 'substitutes').length ? events(m, 'substitutes') : events(m, 'substitutions'); }
function cards(m) { return events(m, 'cards'); }
function isRedCard(c) { return /red|حمر|حمراء|ريد\s*كارد/i.test(String(c?.card ?? c?.type ?? c?.card_type ?? '')); }
function redact(m) { return cards(m).filter(isRedCard); }
function minuteValue(v) { const match=String(v??'').match(/(\d+)(?:\+(\d+))?/); return match ? Number(match[1]) + Number(match[2]||0)/100 : null; }
function minuteText(v) { return text(v).replace(/['’]/g,'’'); }
function eventSide(item, homeKeys, awayKeys) { if(homeKeys.some(k=>text(item?.[k]))) return 'home'; if(awayKeys.some(k=>text(item?.[k]))) return 'away'; const team=norm(item?.team ?? item?.team_name); if(team && team===norm(item?.__home)) return 'home'; if(team && team===norm(item?.__away)) return 'away'; return ''; }
function normalizedGoals(m) { return goals(m).map(g=>{const home=text(g.home_scorer),away=text(g.away_scorer);return {time:text(g.time??g.minute),minute:minuteValue(g.time??g.minute),side:home?'home':away?'away':'',player:home||away||text(g.player),assist:text(g.home_assist||g.away_assist||g.assist),penalty:!!(g.penalty||g.is_penalty),ownGoal:!!(g.own_goal||g.ownGoal),score:text(g.score)};}).filter(g=>g.player||g.side).sort((a,b)=>(a.minute??999)-(b.minute??999));}
function normalizedRedCards(m) { return redact(m).map(c=>({time:text(c.time??c.minute),minute:minuteValue(c.time??c.minute),side:text(c.home_fault)?'home':text(c.away_fault)?'away':'',player:text(c.home_fault||c.away_fault||c.player||c.name),label:text(c.card)})).sort((a,b)=>(a.minute??999)-(b.minute??999));}
function scoreAt(goalsList, minute) { let h=0,a=0; for(const g of goalsList){if(g.minute==null||minute==null||g.minute>=minute) continue; if(g.side==='home')h++;else if(g.side==='away')a++;} return `${h} - ${a}`; }
const pct = (m, labels, side) => statValue(m, labels, side);
function coachEvents(m) {
  const home=sideName(m,'home'), away=sideName(m,'away');
  const primary=events(m,'substitutions');
  if(primary.length) return primary.map(s=>{
    const team=text(s.team??s.team_name); let side=norm(team)===norm(home)?'home':norm(team)===norm(away)?'away':'';
    const rawSide=side|| (s.home_scorer?'home':s.away_scorer?'away':'');
    return {time:text(s.time??s.minute),minute:minuteValue(s.time??s.minute),side:rawSide,team:team||(rawSide==='home'?home:rawSide==='away'?away:''),in:text(s.player_in??s.in??s.substitution_in),out:text(s.player_out??s.out??s.substitution_out),injury:!!s.injury};
  }).filter(s=>s.in||s.out).sort((a,b)=>(a.minute??999)-(b.minute??999));
  return events(m,'substitutes').map(s=>{
    const h=s.home_scorer??s.home??{},a=s.away_scorer??s.away??{};
    const hi=typeof h==='object'?text(h.in):'',ho=typeof h==='object'?text(h.out):'';
    const ai=typeof a==='object'?text(a.in):'',ao=typeof a==='object'?text(a.out):'';
    const side=hi||ho?'home':ai||ao?'away':'';
    return {time:text(s.time??s.minute),minute:minuteValue(s.time??s.minute),side,team:side?(side==='home'?home:away):'',in:hi||ai,out:ho||ao,injury:!!s.injury};
  }).filter(s=>s.in||s.out).sort((a,b)=>(a.minute??999)-(b.minute??999));
}
function normalizedVarEvents(m) {
  return events(m, 'var_events').map(v => {
    const homePlayer = text(v?.home_scorer), awayPlayer = text(v?.away_scorer);
    const side = homePlayer ? 'home' : awayPlayer ? 'away' : '';
    const player = text(v?.player || homePlayer || awayPlayer);
    const assistText = text(v?.home_assist || v?.away_assist);
    const kind = text(v?.kind).toLowerCase();
    const info = text(v?.info);
    const explicitLabel = assistText || text(v?.event || v?.type || v?.decision || v?.description) || '';
    let label = explicitLabel;
    if (!label) {
      if (/missed.?pen/.test(kind) || /جزاء/.test(info)) label = 'ضربة جزاء ضائعة';
      else if (/red/.test(kind) || /طرد/.test(info)) label = 'بطاقة حمراء بعد مراجعة تقنية الفيديو';
      else if (/off.?side/.test(kind)) label = 'تسلل بعد تقنية الفيديو';
      else if (info) label = info;
      else label = 'حدث مراجعة تقنية فيديو مسجل';
    }
    const time = text(v?.time ?? v?.minute).replace(/['’’`]/g, '');
    return { time, minute: minuteValue(time), side, player, label, kind, info, assistText, explicitLabel };
  }).sort((a, b) => (a.minute ?? 999) - (b.minute ?? 999));
}
const STADIUM_AR = { 'ملعب دو سبورت ليسبوا ي بينفيكا دا لوز': 'ملعب دا لوز' };
const stadiumAr = value => { const raw = text(value); return STADIUM_AR[raw] || raw; };
function matchContext(m) {
  const home=sideName(m,'home'), away=sideName(m,'away'), gs=normalizedGoals(m), reds=normalizedRedCards(m);
  const out=[];
  const round=text(m.round??m.match_round);
  const meta=[text(m.league_name??m.league),text(m.date),round?`الجولة ${round}`:'',stadiumAr(m.venue??m.stadium),m.referee?`الحكم ${text(m.referee)}`:'',m.weather?`الطقس ${text(m.weather)}`:''].filter(Boolean);
  if(meta.length) out.push(`سياق المواجهة: ${meta.join(' · ')}.`);
  if(m.source) out.push(`مزود البيانات المسجل في Worker لهذه المباراة: ${text(m.source)}؛ أرقام النتيجة والأحداث تبقى من السطر الأصلي للمصدر.`);
  if(gs.length){
    const first=gs[0];
    out.push(`افتتح ${first.side==='home'?home:first.side==='away'?away:'أحد الفريقين'} التسجيل${first.time?` في د.${first.time}`:''}؛ تسلسل الأهداف المسجل: ${gs.map(g=>`${g.time?`د.${g.time}: `:''}${g.player}${g.score?` (${g.score})`:''}${g.penalty?' — ركلة جزاء':''}${g.ownGoal?' — هدف عكسي':''}`).join('؛ ')}.`);
  } else if(Number(m.home_score??m.homeScore??0)+Number(m.away_score??m.awayScore??0)>0) out.push('النتيجة النهائية متاحة لكن تفاصيل توقيت ومسجلي الأهداف غير متوفرة؛ لذلك ما نقدرش نبني تسلسلاً زمنياً مؤكداً.');
  const incidentsStart=out.length;
  for(const red of reds){
    const team=red.side==='home'?home:red.side==='away'?away:'فريق غير محدد';
    out.push(`طُرد ${red.player||'لاعب'} من ${team}${red.time?` في د.${red.time}`:''}؛ النتيجة قبل البطاقة ${scoreAt(gs,red.minute)}. ${gs[0]?.minute!=null&&red.minute!=null&&red.minute<gs[0].minute?`الطرد سبق الهدف الأول المسجل (د.${gs[0].time})، لذلك تُقرأ أرقام المباراة الإجمالية على ضوء النقص العددي، من دون الجزم بأن الطرد وحده سبّب النتيجة.`:'هذا الحدث غيّر العدد المتاح لأحد الفريقين، لكن الأرقام الإجمالية لا تفصل الأداء قبله وبعده.'}`);
  }
  const subsList=coachEvents(m);
  for(const r of reds){const next=subsList.find(s=>r.minute!=null&&s.minute!=null&&s.minute>r.minute&&s.side===r.side);if(next)out.push(`أول تبديل مسجل لـ${next.team} بعد البطاقة جاء في د.${next.time} (${next.in}${next.out?` بدل ${next.out}`:''})؛ الترتيب موثق، أما قصد المدرب فلا نستنتجه من التوقيت وحده.`);}
  if(!reds.length) out.push('لا تظهر بطاقة حمراء مسجلة في بيانات هذه المواجهة.');
  const cautions=cards(m).filter(c=>!isRedCard(c));
  if(cautions.length){const listed=cautions.slice(0,12).map(c=>{const player=text(c.home_fault||c.away_fault||c.player||'لاعب غير محدد');const team=text(c.home_fault)?home:text(c.away_fault)?away:'فريق غير محدد';return `${c.time?`د.${c.time}: `:''}${player} (${team})`;});out.push(`البطاقات غير الحمراء المسجلة: ${listed.join('؛ ')}${cautions.length>12?'؛ وهناك بطاقات أخرى غير مسماة':''}.`);}
  const injurySubs=subsList.filter(s=>s.injury);
  if(injurySubs.length)out.push(`تسجل البيانات ${injurySubs.length} تبديل/تبديلات مرتبطة بإصابة: ${injurySubs.map(s=>`${s.time?`د.${s.time}: `:''}${s.team}، ${s.out} → ${s.in}`).join('؛ ')}. نعتمد وصف الإصابة كما وصل من المصدر فقط.`);
  const varEvents=normalizedVarEvents(m);
  if(varEvents.length)out.push(`أحداث تقنية الفيديو والركلات المسجلة: ${varEvents.map(v=>{const team=v.side?sideName(m,v.side):'';const who=v.player?`${v.player}${team?` (${team})`:''}`:'';return `${v.time?`د.${v.time}: `:''}${who?`${who} — `:''}${v.label}`;}).join('؛ ')}.`);
  const reportIncidents=out.slice(incidentsStart).filter(line=>!line.startsWith('لا تظهر بطاقة حمراء')&&!line.startsWith('أول تبديل مسجل'));
  if(!m.weather)out.push('الطقس أو ظروف أرضية الملعب غير متاحة في بيانات Worker لهذه المواجهة، لذلك ما ندخلوهاش كتفسير.');
  const formLine=(side,name)=>{const f=m[`${side}_form`];if(!Array.isArray(f)||!f.length)return '';const w=f.filter(x=>/^w$/i.test(String(x))).length,d=f.filter(x=>/^d$/i.test(String(x))).length,l=f.filter(x=>/^l$/i.test(String(x))).length;return `${name} في آخر ${f.length} نتائج المسجلة: ${w} فوز، ${d} تعادل، ${l} خسارة (بحسب بيانات Worker).`;};
  [formLine('home',home),formLine('away',away)].filter(Boolean).forEach(x=>out.push(x));
  return {lines:out,reportIncidents,goals:gs,redCards:reds,substitutions:subsList,home,away};
}
function inferPhase(m, s) {
  const possession = pct(m, ['Ball possession'], s);
  const oppPasses = pct(m, ['Opposition half'], s);
  const shots = pct(m, ['Total shots'], s);
  const box = pct(m, ['Touches in opposition box'], s);
  const xg = pct(m, ['Expected goals (xG)'], s);
  const long = pct(m, ['Accurate long balls'], s);
  const crosses = pct(m, ['Accurate crosses'], s);
  const tackles = pct(m, ['Tackles'], s);
  const interceptions = pct(m, ['Interceptions'], s);
  const blocks = pct(m, ['Blocks'], s);
  const clearances = pct(m, ['Clearances'], s);
  const signals = [];
  if (possession != null) signals.push(possession >= 56 ? 'استحواذ أعلى من نصف المباراة' : possession <= 44 ? 'استحواذ أقل من نصف المباراة' : 'استحواذ متقارب');
  if (oppPasses != null) signals.push(`تمريرات في نصف الخصم: ${fmt(oppPasses)}`);
  if (box != null) signals.push(`لمسات داخل منطقة الخصم: ${fmt(box)}`);
  if (long != null && long > 0) signals.push(`كرات طويلة دقيقة: ${fmt(long)}`);
  if (crosses != null && crosses > 0) signals.push(`عرضيات دقيقة: ${fmt(crosses)}`);
  const defensive = { tackles, interceptions, blocks, clearances };
  let reading = 'المعطيات المتاحة لا تسمح بتحديد شكل البناء أو ضغط الفريق بدقة؛ يلزم الرجوع إلى لقطات المباراة قبل الجزم.';
  if (possession != null && (box != null || shots != null || oppPasses != null)) {
    if (possession >= 56 && ((box != null && box >= 20) || (shots != null && shots >= 13))) reading = `الأرقام تميل إلى استحواذٍ وصل إلى مناطق التهديد: ${box == null ? `التسديدات ${fmt(shots)}` : `${fmt(box)} لمسة في منطقة الخصم`}. هذا يدعم قراءة تقدم الفريق بالكرة، لكنه لا يثبت وحده شكل البناء أو نوع الضغط.`;
    else if (possession >= 56) reading = `استحواذ الفريق مرتفع (${fmt(possession)}%)، لكن مؤشرات الوصول إلى الثلث الأخير لا تكفي وحدها لإثبات اختراق فعّال؛ نميّز بين تداول الكرة وصناعة التهديد.`;
    else if (possession <= 44 && (xg != null || shots != null)) reading = `الفريق لعب باستحواذ أقل (${fmt(possession)}%)، وسجّل ${xg == null ? ` ${fmt(shots)} تسديدة` : `xG بقيمة ${fmt(xg)}`}${shots != null && xg != null ? ` و${fmt(shots)} تسديدة` : ''}؛ هذا يبيّن حجم التهديد المسجل دون سيطرة طويلة، لكنه لا يثبت وحده اعتماد هجمات مرتدة منظّمة.`;
    else reading = `الأرقام لا ترسم هيمنة واضحة بالاستحواذ (${fmt(possession)}%). نقرأ التقدم والضغط من مواضع التمرير واللقطات، لا من النسبة وحدها.`;
  }
  const defensiveSignals = Object.entries({ 'التدخلات': tackles, 'الاعتراضات': interceptions, 'الصدّات': blocks, 'الإبعادات': clearances }).filter(([,v])=>v!=null).map(([k,v])=>`${k} ${fmt(v)}`);
  if (defensiveSignals.length) signals.push(`المؤشرات الدفاعية المسجلة: ${defensiveSignals.join('، ')}؛ وهي لا تكفي وحدها لقياس شدة الضغط.`);
  return { reading, signals, possession, shots, box, xg, oppPasses, defensive };
}
function matchup(m) {
  const h = form(m, 'home'), a = form(m, 'away');
  const hn = Number((h.match(/^\d/ ) || [])[0] || 0), an = Number((a.match(/^\d/) || [])[0] || 0);
  const hBack = h ? h.split('-')[0] : '?', aBack = a ? a.split('-')[0] : '?';
  const hName = sideName(m,'home'), aName = sideName(m,'away');
  let body = `بدأ ${hName} برسم ${h || 'غير مسجل'}، مقابل ${aName} برسم ${a || 'غير مسجل'}. الرسم يصف توزيع البداية فقط، وليس شكل الفريق طوال المباراة؛ قد تتغير البنية مع الاستحواذ أو الضغط.`;
  if (hn && an) {
    if (hn === an) body += ` تماثل عدد لاعبي الخط الخلفي في الرسمين (${hBack} مقابل ${aBack})، لذلك لا يكفي الرسم وحده للحكم على التفوق العددي؛ الأدوار والمسافات هي الفاصل.`;
    else body += ` اختلاف عدد لاعبي الخط الخلفي (${hBack} مقابل ${aBack}) يفتح سؤالاً عن تغطية الأطراف وأنصاف المساحات، لكن بيانات التمركز اللحظي غير متاحة هنا لإثبات أين تحقق التفوق.`;
  }
  return { h, a, body };
}
function roleImpact(m, side) {
  const team = sideName(m, side), players = teamPlayers(m, side);
  const top = [...players].filter(p=>p.rating!=null).sort((a,b)=>b.rating-a.rating).slice(0,2);
  const low = [...players].filter(p=>p.rating!=null).sort((a,b)=>a.rating-b.rating)[0];
  const potm = m?.player_of_the_match ?? m?.potm;
  const potmName = text(potm?.player ?? potm?.name ?? potm);
  const eligiblePotm = potmName && players.some(p => p.name === potmName);
  const summary = players.length ? `${team}: عدد اللاعبين ذوي البيانات في التشكيلة الأساسية ${players.length}.` : `${team}: لا تتوفر قائمة أساسية موثقة في البيانات المستلمة.`;
  const notes = [];
  if (top.length) notes.push(`أعلى تقييمين مسجلين: ${top.map(p=>`${p.name} (${fmt(p.rating)})`).join('، ')}؛ التقييم مؤشر مزود البيانات وليس تفسيراً تكتيكياً بحد ذاته.`);
  if (low) notes.push(`أقل تقييم مسجل: ${low.name} (${fmt(low.rating)}). لا يُستنتج منه وحده سبب الأداء.`);
  if (eligiblePotm) notes.push(`رجل المباراة المسجل: ${potmName}.`);
  return { summary, notes, players };
}
function coaching(m, context=matchContext(m)) {
  const lines=[];
  if(!context.substitutions.length) lines.push('لا تتوفر تبديلات موثقة في بيانات المواجهة؛ ما ننسبوش للمدربين تعديلاً غير مسجل.');
  for(const s of context.substitutions){
    const team=s.team||(s.side==='home'?context.home:s.side==='away'?context.away:'الفريق غير المحدد');
    const timing=context.redCards.filter(r=>r.side===s.side&&r.minute!=null&&s.minute!=null&&r.minute<s.minute).at(-1);
    const goalContext=context.goals.filter(g=>g.minute!=null&&s.minute!=null&&g.minute<s.minute).at(-1);
    const contextBits=[];
    if(timing)contextBits.push(`بعد طرد د.${timing.time}`);
    if(goalContext)contextBits.push(`بعد هدف د.${goalContext.time}`);
    lines.push(`${s.time?`د.${s.time}: `:''}${team}: دخول ${s.in||'لاعب غير محدد'}${s.out?` مكان ${s.out}`:''}${contextBits.length?` (${contextBits.join('، ')})`:''}. أثر التبديل على الخطة يحتاج معرفة مركز اللاعب ومشاهدة ما بعد التغيير.`);
  }
  return lines;
}
export function analyzeTacticalMatch(match) {
  if (!match || typeof match !== 'object') throw new TypeError('A match object is required');
  const m = match.match && typeof match.match === 'object' ? match.match : match;
  const phases = { home: inferPhase(m,'home'), away: inferPhase(m,'away') };
  const context=matchContext(m);
  const hXg=phases.home.xg, aXg=phases.away.xg;
  const dataStatus = [form(m,'home'),form(m,'away')].filter(Boolean).length + (events(m,'statistics').length?1:0);
  return {
    match: m, home: sideName(m,'home'), away: sideName(m,'away'),
    score: `${text(m.home_score ?? m.homeScore ?? '—')} - ${text(m.away_score ?? m.awayScore ?? '—')}`,
    formation: matchup(m), phases,
    roles: { home: roleImpact(m,'home'), away: roleImpact(m,'away') },
    context, coaching: coaching(m,context),
    confidence: { formations: !!(form(m,'home') && form(m,'away')), xg: hXg != null && aXg != null, lineups: lineup(m,'home').length + lineup(m,'away').length, note: 'قراءة استدلالية من الإحصاءات المتاحة؛ لا تتوفر بيانات تتبع المواقع أو فيديو مضمّن.' }
  };
}
export { fmt, form, lineup, teamPlayers, sideName, goals, subs, cards, redact, coachEvents, matchContext, normalizedGoals, normalizedRedCards, normalizedVarEvents };
