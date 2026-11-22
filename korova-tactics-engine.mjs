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
function redact(m) { return cards(m).filter(c => /red|حمر/i.test(String(c.card ?? c.type ?? c.card_type ?? ''))); }
const pct = (m, labels, side) => statValue(m, labels, side);
function coachEvents(m) {
  return subs(m).map(s => ({
    time: text(s.time ?? s.minute),
    homeIn: text(s.home_scorer?.in ?? s.home?.in ?? s.home_in), homeOut: text(s.home_scorer?.out ?? s.home?.out ?? s.home_out),
    awayIn: text(s.away_scorer?.in ?? s.away?.in ?? s.away_in), awayOut: text(s.away_scorer?.out ?? s.away?.out ?? s.away_out)
  })).filter(s => s.homeIn || s.awayIn || s.homeOut || s.awayOut);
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
function coaching(m) {
  const ev = coachEvents(m), red = redact(m);
  const home = sideName(m,'home'), away = sideName(m,'away');
  const goalTimes = goals(m).map(g=>String(g.time ?? g.minute ?? '')).filter(Boolean);
  const lines = [];
  if (!ev.length) lines.push('لا تتوفر في الاستجابة تبديلات موثقة؛ لذلك لا ننسب للمدربين تعديلاً محدداً.');
  for (const s of ev) {
    const pieces=[];
    if(s.homeIn) pieces.push(`${home}: دخول ${s.homeIn}${s.homeOut ? ` مكان ${s.homeOut}`:''}`);
    if(s.awayIn) pieces.push(`${away}: دخول ${s.awayIn}${s.awayOut ? ` مكان ${s.awayOut}`:''}`);
    lines.push(`${s.time ? `د.${s.time}: ` : ''}${pieces.join('؛ ')}. أثر التبديل على البنية يحتاج تأكيد المركز/الرسم بعد التغيير.`);
  }
  if (red.length) lines.push(`تسجل البيانات ${red.length} بطاقة حمراء؛ هذا يفرض إعادة توازن عددي، لكن لا تتوفر خريطة مراكز لاحقة لتحديد شكل التحول بدقة.`);
  else lines.push('لا توجد بطاقة حمراء ظاهرة ضمن البيانات المستلمة؛ لا يعني ذلك غياب كل حدث انضباطي إذا كانت الاستجابة ناقصة.');
  if (goalTimes.length) lines.push(`الأهداف المسجلة عند الدقائق ${goalTimes.join('، ')}؛ مقارنة هذه اللحظات بالتبديلات تساعد في اختبار أثر القرارات، ولا تثبت السببية وحدها.`);
  return lines;
}
export function analyzeTacticalMatch(match) {
  if (!match || typeof match !== 'object') throw new TypeError('A match object is required');
  const m = match.match && typeof match.match === 'object' ? match.match : match;
  const phases = { home: inferPhase(m,'home'), away: inferPhase(m,'away') };
  const hXg=phases.home.xg, aXg=phases.away.xg;
  const dataStatus = [form(m,'home'),form(m,'away')].filter(Boolean).length + (events(m,'statistics').length?1:0);
  return {
    match: m, home: sideName(m,'home'), away: sideName(m,'away'),
    score: `${text(m.home_score ?? m.homeScore ?? '—')} - ${text(m.away_score ?? m.awayScore ?? '—')}`,
    formation: matchup(m), phases,
    roles: { home: roleImpact(m,'home'), away: roleImpact(m,'away') },
    coaching: coaching(m),
    confidence: { formations: !!(form(m,'home') && form(m,'away')), xg: hXg != null && aXg != null, lineups: lineup(m,'home').length + lineup(m,'away').length, note: 'قراءة استدلالية من الإحصاءات المتاحة؛ لا تتوفر بيانات تتبع المواقع أو فيديو مضمّن.' }
  };
}
export { fmt, form, lineup, teamPlayers, sideName, goals, subs, cards, redact, coachEvents };
