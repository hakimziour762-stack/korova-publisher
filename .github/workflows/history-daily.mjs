#!/usr/bin/env node
/**
 * KOROVA HISTORY DAILY — six different categories, one article per category.
 * يستعمل وحدة history-articles.mjs الموجودة ولا يستبدل حراس الحقائق أو الصور.
 * لا توجد تبعيات npm. --preview يكتب ستة ملفات ولا يتصل بـBlogger.
 */
import { pathToFileURL } from "node:url";
import {
  HISTORY_TOPICS,
  createBloggerClient,
  generateAiText,
  runHistory,
  wordCount,
} from "./history-articles.mjs";

const EXCEPTIONAL = new Set([
  "حرب كرة القدم",
  "كارثة ميونخ الجوية",
  "مباراة الجزائر وألمانيا 1982",
]);

export const DAILY_CATEGORIES = Object.freeze([
  { id: "clubs", label: "أندية", match: topic => topic.type === "نادي" },
  { id: "tournaments", label: "بطولات", match: topic => topic.type === "بطولة" },
  { id: "players", label: "لاعبون", match: topic => topic.type === "لاعب" },
  { id: "coaches", label: "مدربون", match: topic => topic.type === "مدرب" },
  { id: "strange", label: "قصص كروية غريبة", match: topic => topic.type === "قصة" && !EXCEPTIONAL.has(topic.name) },
  { id: "exceptional", label: "حروب وأحداث استثنائية", match: topic => EXCEPTIONAL.has(topic.name) },
]);

const CLUB_PRIORITY = [
  "ريال مدريد", "برشلونة", "ليفربول", "أياكس أمستردام", "النادي الأهلي",
  "نادي بورتو", "نادي بنفيكا", "مولودية الجزائر", "شبيبة القبائل", "وفاق سطيف",
];

const META_LINE = /دفتر الوقائع|تعليمات الكتابة|عدد الكلمات|الكلمات المطلوبة|رفضت المسودة|إليك\s+(?:مقال|ملف)|فيما يلي\s+(?:مقال|ملف)|(?:800|950|1000|1100|1200)\s*كلمة|كلمة\s*(?:800|950|1000|1100|1200)/i;

export function cleanGeneratedDraft(raw) {
  let text = String(raw || "").replace(/^\s*```(?:markdown|text)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  const firstHeading = text.search(/^#{2,3}\s/m);
  if (firstHeading > 0) text = text.slice(firstHeading);
  return text.split(/\r?\n/).filter(line => !META_LINE.test(line)).join("\n").trim();
}

export function createRobustWriter(env = process.env, generate = generateAiText) {
  let lastDraft = "";
  return async prompt => {
    const retryWithDraft = lastDraft && /رفضت المسودة السابقة/.test(prompt.user || "");
    const user = String(prompt.user || "") + (retryWithDraft
      ? `\n\nهذه هي المسودة السابقة نفسها. صحح سبب الرفض ولا تفقد الطول والبنية، وأرجع المقال فقط بلا تعليق:\n${lastDraft}`
      : "");
    let best = cleanGeneratedDraft(await generate({ ...prompt, user, env }));

    for (let expansion = 0; expansion < 2 && wordCount(best) < 930; expansion++) {
      const expandPrompt = {
        system: `${prompt.system || ""} أرجع المقال فقط، بلا شرح أو ذكر لتعليمات الكتابة.`,
        user: `${prompt.user}\n\nالمسودة الحالية ناقصة الطول. وسّع هذه المسودة نفسها إلى أكثر من ثمانمئة كلمة واستهدف نحو ألف كلمة، باستعمال وقائع الدفتر فقط. أضف سياقًا وتحليلًا غير مكرر، وحافظ على العناوين، ولا تضف أي رقم غير موجود في الدفتر. أرجع المقال الموسع كاملًا:\n\n${best}`,
        env,
      };
      const expanded = cleanGeneratedDraft(await generate(expandPrompt));
      if (wordCount(expanded) > wordCount(best)) best = expanded;
    }
    lastDraft = best;
    return best;
  };
}

function argumentValue(args, name) {
  const exact = args.indexOf(name);
  if (exact >= 0) return args[exact + 1] || "";
  const found = args.find(arg => arg.startsWith(name + "="));
  return found ? found.slice(name.length + 1) : "";
}

export async function runDailyHistory(options = {}) {
  const env = options.env || process.env;
  const publish = options.publish === true;
  const runOne = options.runOne || runHistory;
  const perCategory = Math.max(1, Number(env.HISTORY_DAILY_PER_CATEGORY || 4));
  const categories = DAILY_CATEGORIES.slice(0, Math.max(1, Math.min(6, Number(options.count || 6))));
  const articles = [], errors = [];
  let activeLabel = "";
  let blogger = null;

  if (publish) {
    const real = options.blogger || await createBloggerClient(env, options.fetchJson);
    const titles = await real.listTitles();
    blogger = {
      listTitles: async () => [...titles],
      publish: async (article, live) => {
        const enriched = { ...article, labels: [...new Set([...(article.labels || []), activeLabel])].slice(0, 8) };
        const post = await real.publish(enriched, live);
        titles.push(article.title);
        return post;
      },
    };
  }

  for (const category of categories) {
    activeLabel = category.label;
    let succeeded = false, attempts = 0;
    const candidates = HISTORY_TOPICS.filter(category.match).sort((a, b) => {
      if (category.id !== "clubs") return 0;
      const ai = CLUB_PRIORITY.indexOf(a.name), bi = CLUB_PRIORITY.indexOf(b.name);
      return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
    });

    for (const topic of candidates) {
      if (attempts >= perCategory) break;
      attempts++;
      const previewFile = `history-preview-${category.id}.html`;
      const writer = options.generateText || createRobustWriter(env, options.aiGenerate);
      const result = await runOne({
        publish,
        topic: topic.name,
        blogger,
        env,
        fetchJson: options.fetchJson,
        generateText: writer,
        previewFile,
        writeFile: options.writeFile,
      });

      if (result.skipped) { attempts--; continue; }

      if (result.published || result.preview) {
        articles.push({ category: category.label, categoryId: category.id, ...result });
        succeeded = true;
        break;
      }

      if (result.errors?.length) {
        errors.push(...result.errors.map(x => ({ category: category.label, ...x })));
      } else if (result.error) {
        errors.push({ category: category.label, topic: topic.name, error: result.error });
      }

      if (result.retry) {
        return {
          ok: false,
          retry: true,
          published: publish ? articles.length : 0,
          count: articles.length,
          target: categories.length,
          articles,
          errors,
        };
      }
    }

    if (!succeeded) {
      errors.push({
        category: category.label,
        error: "لم ينجح موضوع جديد في هذا الصنف خلال المحاولات المخصصة.",
      });
    }
  }

  return {
    ok: articles.length === categories.length,
    preview: !publish,
    published: publish ? articles.length : 0,
    count: articles.length,
    target: categories.length,
    articles,
    errors,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const publish = args.includes("--publish");
  const count = Number(argumentValue(args, "--count") || 6);

  try {
    const result = await runDailyHistory({ publish, count });
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    console.error("KOROVA DAILY HISTORY ERROR:", String(error?.stack || error?.message || error));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
