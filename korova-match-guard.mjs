/**
 * KOROVA Match Report Pre-Publish Guard
 * يتحقق تلقائياً (دون مسح البيانات بصرياً) أن تقرير المباراة يعكس سجل المباراة فعلاً:
 * الأهداف، ركلات الجزاء (المسجلة والضائعة)، تقنية الفيديو، البطاقات، التبديلات، التشكيل والنتيجة.
 *
 * لا ينشر التقرير إلا إذا مرت جميع الفحوصات بحساسية fail.
 * الاستخدام:
 *   node korova-match-guard.mjs --match details.json --html article.html [--strict]
 * الاستيراد برمجياً:
 *   import { verifyMatchArticle } from './korova-match-guard.mjs'
 *   const { ok, checks } = verifyMatchArticle({ match, html })
 */
import fs from 'node:fs';
import { normalizedGoals, normalizedVarEvents, matchContext } from './korova-tactics-engine.mjs';

const normText = value => String(value ?? '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const has = (haystack, needle) => { const n = String(needle ?? '').trim(); return n.length >= 2 && normText(haystack).includes(n); };
const windowAroundAll = (plain, needle, before = 90, after = 140) => { const h = String(plain), n = String(needle); if (!h.includes(n)) return null; const out = []; let i = 0; while ((i = h.indexOf(n, i)) !== -1) { out.push(h.slice(Math.max(0, i - before), i + after)); i += n.length; } return out.join('\n …\n'); };
const subEscapeRe = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function verifyMatchArticle({ match, html, profile }) {
  const m = match?.match && typeof match.match === 'object' ? match.match : match;
  if (!m || typeof m !== 'object') throw new TypeError('A match object is required');
  const raw = String(html ?? '');
  const plain = normText(raw);
  const brief = profile === 'quick-brief' || (!profile && raw.includes('<!-- KOROVA_QUICK_REPORT:brief-v1 -->'));
  const checks = [];
  const add = (id, label, pass, severity, detail) => checks.push({ id, label, pass: !!pass, severity, detail });

  // 1) النتيجة النهائية
  const hs = Number(m.home_score), as = Number(m.away_score);
  const scoreRe = new RegExp(`${subEscapeRe(hs)}\\s*[-–]\\s*${subEscapeRe(as)}`);
  add('score', 'النتيجة النهائية مطابقة', scoreRe.test(plain), 'fail', `المتوقع ${hs} - ${as}`);

  // 2) كل مسجل هدف يظهر في المقال
  const goals = normalizedGoals(m);
  const missingGoalScorers = goals.filter(g => g.player && !has(plain, g.player)).map(g => g.player);
  add('goals', 'مسجلو الأهداف كلهم مذكورون', missingGoalScorers.length === 0, 'fail', missingGoalScorers.length ? `لم تظهر: ${missingGoalScorers.join('، ')}` : `${goals.length} هدف موثق`);

  // 3) ركلات الجزاء الضائعة (var_events kind=missed_pen) — أكثر ما يغيب عن التقارير
  const varEvents = normalizedVarEvents(m);
  const missedPens = varEvents.filter(v => brief ? /missed|ضائع|ضايع|أهدر/i.test(`${v.kind} ${v.info} ${v.assistText} ${v.explicitLabel}`) : /missed|جزاء/.test(`${v.kind} ${v.info} ${v.assistText}`));
  const missedMissing = missedPens.filter(v => {
    if (!v.player) return brief ? !/جزاء ضائعة/i.test(plain) : !/جزاء|penalty|pen/i.test(plain);
    const win = windowAroundAll(plain, v.player);
    return !win || !(brief ? win.includes(`ركلة جزاء ضائعة — ${v.player}`) : /جزاء|penalty|pen/i.test(win));
  });
  add('missed_penalties', 'ركلات الجزاء الضائعة مذكورة بالاسم', missedMissing.length === 0, 'fail', missedMissing.length ? `ضائعة لم تُوثق: ${missedMissing.map(v => `${v.player || '؟'} ${v.time || ''}`).join('، ')}` : (missedPens.length ? `${missedPens.length} ركلة جزاء ضائعة موثقة` : 'لا توجد ركلات جزاء ضائعة في السجل'));

  // 4) باقي أحداث تقنية الفيديو (هدف ملغى، طرد بعد المراجعة...)
  const otherVar = varEvents.filter(v => !missedPens.includes(v));
  const varMissing = otherVar.filter(v => {
    if (!v.player) return false;
    const win = windowAroundAll(plain, v.player);
    if (!win) return true;
    return !/ملغى|ملغي|فار|VAR|طرد|حمراء|مراجعة/i.test(win);
  });
  add('var_events', 'أحداث تقنية الفيديو بالأسم والدقيقة', otherVar.length === 0 || (varMissing.length === 0 && /تقنية الفيديو|الفار|VAR|المراجعة|مراجعة/i.test(plain)), 'fail', varMissing.length ? `لم تُوثق: ${varMissing.map(v => `${v.player} ${v.time || ''}`).join('، ')}` : (otherVar.length ? `${otherVar.length} حدث تقنية فيديو موثق` : 'لا توجد أحداث تقنية فيديو في السجل'));

  // 5) البطاقات الحمراء
  const reds = (Array.isArray(m.cards) ? m.cards : []).filter(c => /red|حمر|حمراء|ريد/i.test(String(c?.card ?? c?.type ?? c?.card_type ?? '')));
  const redMissing = reds.filter(c => { const p = String(c.home_fault || c.away_fault || c.player || '').trim(); return p && !has(plain, p); });
  add('red_cards', 'البطاقات الحمراء بالأسم', redMissing.length === 0, 'fail', redMissing.length ? `لم تُذكر: ${redMissing.map(c => c.home_fault || c.away_fault || c.player).join('، ')}` : (reds.length ? `${reds.length} بطاقة حمراء موثقة` : 'لا توجد بطاقات حمراء'));

  if (brief) {
    const failed=checks.filter(c=>!c.pass).length;
    return {ok:failed===0,matchId:String(m.id??m.event_key??''),checks,failed,warnings:0};
  }

  // 6) البطاقات الصفراء (تحذير — ليس حاجز نشر)
  const yellows = (Array.isArray(m.cards) ? m.cards : []).filter(c => !/red|حمر|حمراء|ريد/i.test(String(c?.card ?? c?.type ?? c?.card_type ?? '')) && /yellow|صفر|انذار|إنذار/i.test(String(c?.card ?? c?.type ?? c?.card_type ?? '')));
  const yellowNames = yellows.map(c => String(c.home_fault || c.away_fault || c.player || '').trim()).filter(Boolean);
  const yellowNamed = yellowNames.filter(p => has(plain, p)).length;
  const yellowOk = !yellowNames.length || yellowNamed >= Math.min(yellowNames.length, 3);
  add('yellow_cards', 'أسماء أبرز البطاقات الصفراء', yellowOk, 'warn', `ذُكر ${yellowNamed} من ${yellowNames.length} باسم اللاعب`);

  // 7) التبديلات الداخلة (تحذير)
  const subs = Array.isArray(m.substitutions) && m.substitutions.length ? m.substitutions : (Array.isArray(m.substitutes) ? m.substitutes : []);
  const inNames = subs.map(s => String(s?.player_in ?? s?.in ?? s?.substitution_in ?? (typeof s?.away_scorer === 'object' ? s.away_scorer?.in : '') ?? (typeof s?.home_scorer === 'object' ? s.home_scorer?.in : '')).trim()).filter(Boolean);
  const subsNamed = inNames.filter(n => has(plain, n)).length;
  add('substitutions', 'اللاعبون الداخلون بالتبديل مذكورون', !inNames.length || subsNamed >= Math.min(3, inNames.length), 'warn', `ذُكر ${subsNamed} من ${inNames.length} داخل (لاحظ أن تقرير ما وراء كرة القدم يركز على أثر البدلاء فقط)`);

  // 8) التشكيلان كما ورد من المزود (تحذير — قد يتعارض مع بيان رسمي)
  const hForm = String(m.home_formation ?? '').trim(), aForm = String(m.away_formation ?? '').trim();
  add('formations', 'التشكيلان المنشوران مطابقان للبيانات', (!hForm || has(plain, hForm)) && (!aForm || has(plain, aForm)), 'warn', hForm || aForm ? `المتوقع: ${hForm || '—'} / ${aForm || '—'}${plain.includes('مزود') || plain.includes('FotMob') ? ' (منسوبان للمزود في النص)' : ' (تنبيه: لا يُنسب صراحة للمزود في النص)'}` : 'لا توجد تشكيلات في السجل');

  // 9) مؤشرات إحصائية أساسية (xG والاستحواذ) — تحذير
  const xg = (m.statistics || []).find(s => /expected goals/i.test(String(s?.type_en ?? s?.type ?? '')));
  const poss = (m.statistics || []).find(s => /possession/i.test(String(s?.type_en ?? s?.type ?? '')));
  const hasXg = !xg || has(plain, String(xg.home)) || has(plain, 'xG');
  const hasPoss = !poss || has(plain, String(poss.home)) || /استحواذ/.test(plain);
  add('key_stats', 'مؤشرات xG والاستحواذ ظاهرة', hasXg && hasPoss, 'warn', `${xg ? `xG ${xg.home}-${xg.away}` : 'xG غير متاح'} | ${poss ? `استحواذ ${poss.home}-${poss.away}` : 'استحواذ غير متاح'}`);

  const failed = checks.filter(c => !c.pass && c.severity === 'fail');
  const warnings = checks.filter(c => !c.pass && c.severity === 'warn');
  return { ok: failed.length === 0, matchId: String(m.id ?? m.event_key ?? ''), checks, failed: failed.length, warnings: warnings.length };
}

function parseArgs(argv) {
  const args = { match: '', html: '', strict: false };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--strict') args.strict = true;
    else if (k === '--match') args.match = argv[++i];
    else if (k === '--html') args.html = argv[++i];
    else if (k === '--help' || k === '-h') { console.log('node korova-match-guard.mjs --match details.json --html article.html [--strict]'); process.exit(0); }
  }
  return args;
}
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const args = parseArgs(process.argv);
  if (!args.match || !args.html) { console.error('مطلوب: --match <details.json> --html <article.html> [--strict]'); process.exit(2); }
  const match = JSON.parse(fs.readFileSync(args.match, 'utf8'));
  const html = fs.readFileSync(args.html, 'utf8');
  const report = verifyMatchArticle({ match, html });
  console.log(JSON.stringify(report, null, 2));
  const blocking = report.checks.filter(c => !c.pass && c.severity === 'fail').length + (args.strict ? report.checks.filter(c => !c.pass && c.severity === 'warn').length : 0);
  process.exit(blocking ? 1 : 0);
}
