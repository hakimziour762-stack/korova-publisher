/** بصمة المقال — نفس القصة = نفس المفتاح. */

export function normTitle(s) {
  let t = String(s || "").toLowerCase();
  t = t.replace(/^كوروفا\s*/g, "");
  t = t.replace(/[إأآا]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي");
  t = t.replace(/celtic\s*fc/g, "celtic");
  t = t.replace(/ابسويتش/g, "ايبسويتش");
  t = t.replace(/mbappe|mbappé/g, "مبابي");
  t = t.replace(/mourinho/g, "مورينيو");
  t = t.replace(/^خبر رياضي\s*:?\s*/g, "");
  t = t.replace(/\s*[—\-]\s*تفاصيل ومستجدات داخل البطوله?/g, "");
  t = t.replace(/[^\w\u0600-\u06FF]+/g, " ");
  return t.replace(/\s+/g, " ").trim();
}

export function parseMatch(title) {
  const m = String(title || "").match(
    /(.+?)\s+(?:تفوز على|يفوز على|فازت على|فاز على|تخسر أمام|يخسر أمام|تعادل(?:ت)?(?: مع| و))\s+(.+?)\s*\(\s*(\d+)\s*[-–]\s*(\d+)\s*\)/
  );
  if (!m) return null;
  const teams = [normTitle(m[1]), normTitle(m[2])].filter(Boolean).sort();
  const scores = [m[3], m[4]].sort();
  if (teams.length < 2) return null;
  return "match:" + teams.join("|") + "|" + scores.join("-");
}

export function storyKey(title) {
  const raw = String(title || "");
  const n = normTitle(raw);
  const match = parseMatch(raw);
  if (match) return match;
  if (/بيليه/.test(n) && /مارادونا/.test(n)) return "topic:pele-maradona";
  if (/مبابي/.test(n) && /(برشلونه|كامب نو|كلاسيكو)/.test(n) && /(فوز|يفوز|تنتصر|ينتصر|يقود|يمنح|هدفين|انتصار)/.test(n)) {
    return "topic:mbappe-clasico";
  }
  if (/هاري كين/.test(n) && /(مشاركات|ويمبلي)/.test(n)) return "topic:kane-caps-2026";
  if (/سكوت/.test(n) && /(ارسنال|تشيلسي|ليفربول|بورنموث)/.test(n)) return "topic:alex-scott";
  if (/مبابي/.test(n) && /(صين|رعاه|اعتذر|ماو)/.test(n)) return "topic:mbappe-china";
  if (/سلتيك|celtic/.test(n) && /(سيلتا|فيجو|سلتا)/.test(n)) return "topic:celtic-celta";
  if (/ايبسويتش/.test(n) && /نوتنغهام|فورست/.test(n) && /(تعادل|انسيسو|نقطه|ينقذ)/.test(n)) {
    return "topic:ipswich-forest-oct";
  }
  return "title:" + n;
}

export function similar(a, b) {
  const x = normTitle(a);
  const y = normTitle(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length >= 18 && y.includes(x)) return 0.95;
  if (y.length >= 18 && x.includes(y)) return 0.95;
  const wa = x.split(" ").filter((w) => w.length > 2);
  const wb = y.split(" ").filter((w) => w.length > 2);
  if (!wa.length || !wb.length) return 0;
  const sa = new Set(wa);
  const sb = new Set(wb);
  let hit = 0;
  for (const w of sa) if (sb.has(w)) hit++;
  return hit / Math.max(sa.size, sb.size);
}

export function hoursBetween(a, b) {
  const da = new Date(a);
  const db = new Date(b);
  if (Number.isNaN(da.getTime()) || Number.isNaN(db.getTime())) return 9999;
  return Math.abs(da.getTime() - db.getTime()) / 36e5;
}

/** الإحصائيات الشهرية بنفس العنوان تبقى. */
export function isRefreshOk(key, hours) {
  if (key.startsWith("title:") && /هدافو /.test(key) && hours > 14 * 24) return true;
  if (key.startsWith("title:") && /ترتيب /.test(key) && hours > 3 * 24) return true;
  return false;
}

export function isDupPair(p, q) {
  const ka = storyKey(p.title);
  const kb = storyKey(q.title);
  const hrs = hoursBetween(p.published, q.published);
  if (ka === kb && ka.startsWith("topic:")) return true;
  if (ka === kb && ka.startsWith("match:")) return true;
  if (ka === kb && ka.startsWith("title:")) {
    if (isRefreshOk(ka, hrs)) return false;
    return hrs <= 14 * 24;
  }
  if (similar(p.title, q.title) >= 0.9 && hrs <= 72) return true;
  return false;
}
