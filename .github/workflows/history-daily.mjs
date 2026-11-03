#!/usr/bin/env node

// worker/history-daily.mjs
import { writeFile as fsWriteFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

// worker/history-articles.mjs
var HISTORY_CFG = Object.freeze({
  minWords: 800,
  imageCount: 3,
  maxAttempts: 6,
  maxWriterAttempts: 3,
  requestTimeoutMs: 18e4,
  previewFile: "history-preview.html"
});
var HISTORY_TOPICS = [
  { name: "\u0631\u064A\u0627\u0644 \u0645\u062F\u0631\u064A\u062F", type: "\u0646\u0627\u062F\u064A" },
  { name: "\u0628\u0631\u0634\u0644\u0648\u0646\u0629", type: "\u0646\u0627\u062F\u064A" },
  { name: "\u0644\u064A\u0641\u0631\u0628\u0648\u0644", type: "\u0646\u0627\u062F\u064A" },
  { name: "\u0623\u064A\u0627\u0643\u0633 \u0623\u0645\u0633\u062A\u0631\u062F\u0627\u0645", type: "\u0646\u0627\u062F\u064A" },
  { name: "\u0645\u0648\u0644\u0648\u062F\u064A\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631", type: "\u0646\u0627\u062F\u064A", aliases: ["Mouloudia d'Alger", "Mouloudia", "MCA"] },
  { name: "\u0634\u0628\u064A\u0628\u0629 \u0627\u0644\u0642\u0628\u0627\u0626\u0644", type: "\u0646\u0627\u062F\u064A" },
  { name: "\u0648\u0641\u0627\u0642 \u0633\u0637\u064A\u0641", type: "\u0646\u0627\u062F\u064A", aliases: ["Entente de Setif", "ES Setif", "ESS"] },
  { name: "\u0627\u0644\u0646\u0627\u062F\u064A \u0627\u0644\u0623\u0647\u0644\u064A", type: "\u0646\u0627\u062F\u064A" },
  { name: "\u0646\u0627\u062F\u064A \u0628\u0648\u0631\u062A\u0648", type: "\u0646\u0627\u062F\u064A" },
  { name: "\u0646\u0627\u062F\u064A \u0628\u0646\u0641\u064A\u0643\u0627", type: "\u0646\u0627\u062F\u064A" },
  { name: "\u0643\u0623\u0633 \u0627\u0644\u0639\u0627\u0644\u0645 \u0644\u0643\u0631\u0629 \u0627\u0644\u0642\u062F\u0645", type: "\u0628\u0637\u0648\u0644\u0629", aliases: ["\u0643\u0623\u0633 \u0627\u0644\u0639\u0627\u0644\u0645"] },
  { name: "\u062F\u0648\u0631\u064A \u0623\u0628\u0637\u0627\u0644 \u0623\u0648\u0631\u0648\u0628\u0627", type: "\u0628\u0637\u0648\u0644\u0629" },
  { name: "\u0643\u0623\u0633 \u0623\u0645\u0645 \u0623\u0641\u0631\u064A\u0642\u064A\u0627", type: "\u0628\u0637\u0648\u0644\u0629", aliases: ["\u0643\u0623\u0633 \u0627\u0644\u0623\u0645\u0645 \u0627\u0644\u0625\u0641\u0631\u064A\u0642\u064A\u0629", "\u0643\u0623\u0633 \u0627\u0644\u0623\u0645\u0645 \u0627\u0644\u0623\u0641\u0631\u064A\u0642\u064A\u0629"] },
  { name: "\u0643\u0648\u0628\u0627 \u0623\u0645\u0631\u064A\u0643\u0627", type: "\u0628\u0637\u0648\u0644\u0629" },
  { name: "\u062F\u0648\u0631\u064A \u0623\u0628\u0637\u0627\u0644 \u0623\u0641\u0631\u064A\u0642\u064A\u0627", type: "\u0628\u0637\u0648\u0644\u0629" },
  { name: "\u0643\u0623\u0633 \u0627\u0644\u0639\u0627\u0644\u0645 \u0644\u0644\u0623\u0646\u062F\u064A\u0629", type: "\u0628\u0637\u0648\u0644\u0629" },
  { name: "\u0627\u0644\u062F\u0648\u0631\u064A \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A \u0627\u0644\u0645\u0645\u062A\u0627\u0632", type: "\u0628\u0637\u0648\u0644\u0629" },
  { name: "\u0627\u0644\u062F\u0648\u0631\u064A \u0627\u0644\u0625\u0633\u0628\u0627\u0646\u064A", type: "\u0628\u0637\u0648\u0644\u0629", aliases: ["\u0644\u0627 \u0644\u064A\u063A\u0627"] },
  { name: "\u0631\u0627\u0628\u062D \u0645\u0627\u062C\u0631", type: "\u0644\u0627\u0639\u0628" },
  { name: "\u0644\u062E\u0636\u0631 \u0628\u0644\u0648\u0645\u064A", type: "\u0644\u0627\u0639\u0628" },
  { name: "\u0632\u064A\u0646 \u0627\u0644\u062F\u064A\u0646 \u0632\u064A\u062F\u0627\u0646", type: "\u0644\u0627\u0639\u0628" },
  { name: "\u062F\u064A\u064A\u063A\u0648 \u0645\u0627\u0631\u0627\u062F\u0648\u0646\u0627", type: "\u0644\u0627\u0639\u0628" },
  { name: "\u0628\u064A\u0644\u064A\u0647", type: "\u0644\u0627\u0639\u0628" },
  { name: "\u064A\u0648\u0647\u0627\u0646 \u0643\u0631\u0648\u064A\u0641", type: "\u0644\u0627\u0639\u0628" },
  { name: "\u0641\u0631\u0627\u0646\u0632 \u0628\u0643\u0646\u0628\u0627\u0648\u0631", type: "\u0644\u0627\u0639\u0628" },
  { name: "\u062C\u0648\u0631\u062C \u0648\u064A\u0627", type: "\u0644\u0627\u0639\u0628" },
  { name: "\u0635\u0627\u0645\u0648\u064A\u0644 \u0625\u064A\u062A\u0648", type: "\u0644\u0627\u0639\u0628" },
  { name: "\u062F\u064A\u062F\u064A\u064A\u0647 \u062F\u0631\u0648\u063A\u0628\u0627", type: "\u0644\u0627\u0639\u0628" },
  { name: "\u0623\u0644\u064A\u0643\u0633 \u0641\u064A\u0631\u063A\u0633\u0648\u0646", type: "\u0645\u062F\u0631\u0628" },
  { name: "\u0623\u0631\u0633\u064A\u0646 \u0641\u064A\u0646\u063A\u0631", type: "\u0645\u062F\u0631\u0628" },
  { name: "\u0643\u0627\u0631\u0644\u0648 \u0623\u0646\u0634\u064A\u0644\u0648\u062A\u064A", type: "\u0645\u062F\u0631\u0628" },
  { name: "\u0628\u064A\u0628 \u063A\u0648\u0627\u0631\u062F\u064A\u0648\u0644\u0627", type: "\u0645\u062F\u0631\u0628" },
  { name: "\u062C\u0648\u0632\u064A\u0647 \u0645\u0648\u0631\u064A\u0646\u064A\u0648", type: "\u0645\u062F\u0631\u0628" },
  { name: "\u062C\u0645\u0627\u0644 \u0628\u0644\u0645\u0627\u0636\u064A", type: "\u0645\u062F\u0631\u0628" },
  { name: "\u062D\u0631\u0628 \u0643\u0631\u0629 \u0627\u0644\u0642\u062F\u0645", type: "\u0642\u0635\u0629" },
  { name: "\u0643\u0627\u0631\u062B\u0629 \u0645\u064A\u0648\u0646\u062E \u0627\u0644\u062C\u0648\u064A\u0629", type: "\u0642\u0635\u0629" },
  { name: "\u0641\u0636\u064A\u062D\u0629 \u062E\u064A\u062E\u0648\u0646", type: "\u0642\u0635\u0629" },
  { name: "\u064A\u062F \u0645\u0627\u0631\u0627\u062F\u0648\u0646\u0627", type: "\u0642\u0635\u0629", aliases: ["\u064A\u062F \u0645\u0627\u0631\u0627\u062F\u0648\u0646\u0627 1986"] },
  { name: "\u0645\u0644\u062D\u0645\u0629 \u0625\u0633\u0637\u0646\u0628\u0648\u0644 2005", type: "\u0642\u0635\u0629", aliases: ["\u0646\u0647\u0627\u0626\u064A \u0625\u0633\u0637\u0646\u0628\u0648\u0644 2005", "\u0646\u0647\u0627\u0626\u064A \u062F\u0648\u0631\u064A \u0623\u0628\u0637\u0627\u0644 \u0623\u0648\u0631\u0648\u0628\u0627 2005"] },
  { name: "\u0645\u0639\u062C\u0632\u0629 \u0644\u064A\u0633\u062A\u0631 \u0633\u064A\u062A\u064A 2016", type: "\u0642\u0635\u0629", aliases: ["\u0645\u0639\u062C\u0632\u0629 \u0644\u064A\u0633\u062A\u0631 \u0633\u064A\u062A\u064A"] },
  { name: "\u0645\u0639\u062C\u0632\u0629 \u0628\u064A\u0631\u0646 1954", type: "\u0642\u0635\u0629" },
  { name: "\u0645\u0628\u0627\u0631\u0627\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631 \u0648\u0623\u0644\u0645\u0627\u0646\u064A\u0627 1982", type: "\u0642\u0635\u0629" },
  { name: "\u0632\u0627\u0626\u064A\u0631 \u0648\u0631\u0643\u0644\u0629 1974", type: "\u0642\u0635\u0629" },
  { name: "\u0645\u0628\u0627\u0631\u0627\u0629 149-0 \u0641\u064A \u0645\u062F\u063A\u0634\u0642\u0631", type: "\u0642\u0635\u0629" },
  { name: "\u0623\u0633\u062A\u0631\u0627\u0644\u064A\u0627 \u0648\u0633\u0627\u0645\u0648\u0627 \u0627\u0644\u0623\u0645\u0631\u064A\u0643\u064A\u0629 31-0", type: "\u0642\u0635\u0629" },
  { name: "\u063A\u0627\u0646\u0627 \u0648\u0627\u0644\u0623\u0648\u0631\u0648\u063A\u0648\u0627\u064A 2010", type: "\u0642\u0635\u0629" },
  { name: "\u0642\u0636\u064A\u0629 \u0643\u0627\u0644\u062A\u0634\u064A\u0648\u0628\u0648\u0644\u064A", type: "\u0642\u0635\u0629" },
  { name: "\u0647\u062F\u0641 \u0625\u0646\u062C\u0644\u062A\u0631\u0627 1966", type: "\u0642\u0635\u0629" }
];
var TITLE_SUFFIX = {
  "\u0646\u0627\u062F\u064A": "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0646\u0627\u062F\u064A \u0648\u0645\u062D\u0637\u0627\u062A\u0647",
  "\u0628\u0637\u0648\u0644\u0629": "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0628\u0637\u0648\u0644\u0629 \u0648\u0645\u062D\u0637\u0627\u062A\u0647\u0627",
  "\u0644\u0627\u0639\u0628": "\u0627\u0644\u0645\u0633\u064A\u0631\u0629 \u0648\u0627\u0644\u0645\u062D\u0637\u0627\u062A",
  "\u0645\u062F\u0631\u0628": "\u0627\u0644\u0645\u0633\u064A\u0631\u0629 \u0627\u0644\u062A\u062F\u0631\u064A\u0628\u064A\u0629",
  "\u0642\u0635\u0629": "\u0627\u0644\u0642\u0635\u0629 \u0648\u0627\u0644\u0645\u062D\u0637\u0627\u062A \u0627\u0644\u0645\u0648\u062B\u0642\u0629"
};
function cleanText(value) {
  return String(value ?? "").replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<style\b[\s\S]*?<\/style>/gi, " ").replace(/<[^>]*>/g, " ").replace(/\[([^\]]+)\]\([^\)]+\)/g, "$1").replace(/\[\d+\]/g, " ").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}
function normalized(value) {
  return cleanText(value).normalize("NFKD").replace(new RegExp("\\p{M}+", "gu"), "").replace(/[\u064B-\u065F\u0670]/g, "").replace(/[إأآٱ]/g, "\u0627").replace(/ى/g, "\u064A").replace(/ة/g, "\u0647").toLowerCase();
}
function normalizeDigits(value) {
  return String(value ?? "").replace(/[٠-٩]/g, (d) => String("\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669".indexOf(d))).replace(/[۰-۹]/g, (d) => String("\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9".indexOf(d)));
}
function entityKey(value) {
  const first = cleanText(value).split(/[:|—–\-⭐🌟✨]/)[0];
  return normalized(first).replace(/\b(?:نادي|المنتخب|منتخب|كرة القدم|fc|cf)\b/gi, " ").replace(/[^\p{L}\p{N}]+/gu, "");
}
function wordCount(value) {
  const text = cleanText(value);
  return text ? text.split(/\s+/).filter(Boolean).length : 0;
}
function historyTitle(topic) {
  const suffix = TITLE_SUFFIX[topic.type] || TITLE_SUFFIX["\u0642\u0635\u0629"];
  return `\u0645\u0644\u0641 \u062A\u0627\u0631\u064A\u062E\u064A \u0639\u0646 ${topic.name}: ${suffix}`.slice(0, 90);
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[ch]);
}
function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, "&#96;");
}
function richText(value) {
  return escapeHtml(value).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}
function parseBlocks(text) {
  const blocks = [];
  for (const rawLine of String(text || "").replace(/\r/g, "").split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const heading = line.match(/^(#{2,3})\s+(.+)$/);
    if (heading) {
      blocks.push({ kind: heading[1].length === 2 ? "h2" : "h3", text: heading[2].trim() });
      continue;
    }
    if (/^>\s*/.test(line)) {
      blocks.push({ kind: "quote", text: line.replace(/^>\s*/, "") });
      continue;
    }
    if (line.length <= 1e3) {
      blocks.push({ kind: "p", text: line });
    } else {
      const pieces = line.split(/(?<=[.!؟])\s+/);
      let piece = "";
      for (const sentence of pieces) {
        if (piece && (piece + " " + sentence).length > 900) {
          blocks.push({ kind: "p", text: piece });
          piece = sentence;
        } else {
          piece = piece ? `${piece} ${sentence}` : sentence;
        }
      }
      if (piece) blocks.push({ kind: "p", text: piece });
    }
  }
  return blocks;
}
function numberSet(value) {
  let text = normalizeDigits(value);
  for (let guard = 0; guard < 4; guard++) {
    const compact = text.replace(/(\d)[,\u066C\u202F\u00A0](?=\d{3}(?:\D|$))/g, "$1");
    if (compact === text) break;
    text = compact;
  }
  return new Set((text.match(/\d+(?:[.,]\d+)?/g) || []).map((n) => n.replace(",", ".")));
}
function comparisonWords(value) {
  return normalized(value).replace(/[^\p{L}\p{N}]+/gu, " ").split(/\s+/).filter(Boolean);
}
function hasCopiedPhrase(source, generated, length = 12) {
  const sourceWords = comparisonWords(source);
  const generatedWords = comparisonWords(generated);
  if (sourceWords.length < length || generatedWords.length < length) return false;
  const phrases = /* @__PURE__ */ new Set();
  for (let i = 0; i <= sourceWords.length - length; i++) {
    phrases.add(sourceWords.slice(i, i + length).join(" "));
  }
  for (let i = 0; i <= generatedWords.length - length; i++) {
    if (phrases.has(generatedWords.slice(i, i + length).join(" "))) return true;
  }
  return false;
}
function validateGeneratedText(text, factsPacket, sourceRaw = factsPacket, options = {}) {
  const value = String(text || "").trim();
  const words = wordCount(value);
  if (options.enforceMinWords !== false && words < HISTORY_CFG.minWords) return { ok: false, reason: `\u0627\u0644\u0646\u0635 ${words}/${HISTORY_CFG.minWords} \u0643\u0644\u0645\u0629`, words };
  if (/<[a-z][^>]*>/i.test(value) || /```|https?:\/\//i.test(value)) {
    return { ok: false, reason: "\u0627\u0644\u0646\u0635 \u064A\u062D\u062A\u0648\u064A HTML \u0623\u0648 \u0631\u0627\u0628\u0637\u064B\u0627 \u0623\u0648 \u0643\u062A\u0644\u0629 \u0643\u0648\u062F", words };
  }
  const blocks = parseBlocks(value);
  const headings = blocks.filter((x) => x.kind === "h2" || x.kind === "h3").length;
  const paragraphs = blocks.filter((x) => x.kind === "p").length;
  if (headings < 2 || paragraphs < 5) return { ok: false, reason: "\u0627\u0644\u0628\u0646\u064A\u0629 \u062A\u062D\u062A\u0627\u062C \u0639\u0646\u0648\u0627\u0646\u064A\u0646 \u06485 \u0641\u0642\u0631\u0627\u062A \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644", words };
  const sourceNumbers = numberSet(sourceRaw);
  const unknown = [...numberSet(value)].filter((n) => !sourceNumbers.has(n));
  if (unknown.length) return { ok: false, reason: `\u0623\u0631\u0642\u0627\u0645 \u062E\u0627\u0631\u062C \u062F\u0641\u062A\u0631 \u0627\u0644\u0648\u0642\u0627\u0626\u0639: ${unknown.slice(0, 6).join("\u060C ")}`, words, unknown };
  if (hasCopiedPhrase(sourceRaw, value)) return { ok: false, reason: "\u0645\u0642\u0637\u0639 \u0645\u0646\u0633\u0648\u062E \u0645\u0646 \u0627\u0644\u0645\u0635\u062F\u0631", words };
  return { ok: true, words, headings, paragraphs };
}
function temporaryError(error) {
  const status = Number(error?.status || 0);
  return status === 429 || status >= 500 || /429|quota|rate\s*limit|timeout|network|HTTP\s+5\d\d/i.test(String(error?.message || error));
}
async function fetchJson(url, options = {}) {
  const retries = options.retries ?? 1;
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        method: options.method || "GET",
        headers: { "User-Agent": "KorovaHistoryArticles/1.0", ...options.headers || {} },
        body: options.body,
        signal: AbortSignal.timeout(options.timeoutMs || HISTORY_CFG.requestTimeoutMs)
      });
      const text = await response.text();
      if (response.ok) {
        try {
          return JSON.parse(text);
        } catch {
          throw new Error(`JSON \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0645\u0646 ${new URL(url).hostname}`);
        }
      }
      const error = new Error(`HTTP ${response.status} \u0645\u0646 ${new URL(url).hostname}`);
      error.status = response.status;
      lastError = error;
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt >= retries) throw error;
      const retryAfter = Number(response.headers.get("retry-after") || 0);
      await new Promise((resolve) => setTimeout(resolve, Math.min(1e4, Math.max(500, retryAfter * 1e3 || 800 * (attempt + 1)))));
    } catch (error) {
      lastError = error;
      if (attempt >= retries || !temporaryError(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.min(1e4, 800 * (attempt + 1))));
    }
  }
  throw lastError || new Error("\u0641\u0634\u0644 \u0627\u0644\u0637\u0644\u0628.");
}
async function generateAiText({ system, user, env = process.env }) {
  const provider = String(env.HISTORY_AI_PROVIDER || (env.NVIDIA_API_KEY ? "nvidia" : "gemini")).toLowerCase();
  if (provider === "nvidia") {
    if (!env.NVIDIA_API_KEY) throw new Error("NVIDIA_API_KEY \u0646\u0627\u0642\u0635.");
    const model = env.HISTORY_AI_MODEL || "nvidia/nemotron-3-ultra-550b-a55b";
    const data = await fetchJson("https://integrate.api.nvidia.com/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${env.NVIDIA_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "system", content: system }, { role: "user", content: user }], temperature: 0.55, max_tokens: 6500 })
    });
    const content = data?.choices?.[0]?.message?.content;
    return Array.isArray(content) ? content.map((x) => x.text || "").join("\n") : String(content || "");
  }
  if (provider === "gemini") {
    if (!env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY \u0646\u0627\u0642\u0635.");
    const model = String(env.HISTORY_AI_MODEL || "gemini-3.8-flash").replace(/^models\//, "");
    const data = await fetchJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": env.GEMINI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature: 0.55, maxOutputTokens: 6500 }
      })
    });
    return (data?.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join("\n");
  }
  throw new Error("HISTORY_AI_PROVIDER \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 nvidia \u0623\u0648 gemini.");
}
var HISTORY_TYPE_DESIGN = {
  "\u0646\u0627\u062F\u064A": {
    tag: "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0623\u0646\u062F\u064A\u0629",
    subtitle: "\u0627\u0644\u062A\u0623\u0633\u064A\u0633 | \u0627\u0644\u0623\u062C\u064A\u0627\u0644 | \u0627\u0644\u0628\u0637\u0648\u0644\u0627\u062A | \u0627\u0644\u0625\u0631\u062B",
    schema: "SportsTeam",
    hero: (name) => `\u062A\u0627\u0631\u064A\u062E ${name}`,
    angle: "\u064A\u0631\u0643\u0632 \u0639\u0644\u0649 \u0645\u062D\u0637\u0627\u062A \u0627\u0644\u0646\u0627\u062F\u064A \u0648\u0623\u062C\u064A\u0627\u0644\u0647 \u0648\u0647\u0648\u064A\u062A\u0647 \u0627\u0644\u0643\u0631\u0648\u064A\u0629\u060C \u0645\u0639 \u0631\u0628\u0637 \u0627\u0644\u0623\u062D\u062F\u0627\u062B \u0628\u0633\u064A\u0627\u0642\u0647\u0627 \u0628\u062F\u0644 \u0639\u0631\u0636\u0647\u0627 \u0643\u0633\u0631\u062F \u0632\u0645\u0646\u064A \u062C\u0627\u0641.",
    accent: "#d4af37",
    accent2: "#f1d36a"
  },
  "\u0628\u0637\u0648\u0644\u0629": {
    tag: "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0628\u0637\u0648\u0644\u0627\u062A",
    subtitle: "\u0627\u0644\u0646\u0634\u0623\u0629 | \u0627\u0644\u062A\u0637\u0648\u0631 | \u0627\u0644\u0645\u0646\u0627\u0641\u0633\u0629 | \u0627\u0644\u0645\u062D\u0637\u0627\u062A",
    schema: "SportsEvent",
    hero: (name) => `\u062A\u0627\u0631\u064A\u062E ${name}`,
    angle: "\u064A\u062A\u062A\u0628\u0639 \u0646\u0634\u0623\u0629 \u0627\u0644\u0628\u0637\u0648\u0644\u0629 \u0648\u062A\u0637\u0648\u0631\u0647\u0627 \u0648\u0623\u0628\u0631\u0632 \u0645\u062D\u0637\u0627\u062A\u0647\u0627\u060C \u0648\u064A\u0634\u0631\u062D \u0623\u0647\u0645\u064A\u062A\u0647\u0627 \u0627\u0644\u0643\u0631\u0648\u064A\u0629 \u0641\u064A \u062D\u062F\u0648\u062F \u0627\u0644\u0645\u0627\u062F\u0629 \u0627\u0644\u0645\u0635\u062F\u0631\u064A\u0629.",
    accent: "#d4af37",
    accent2: "#f1d36a"
  },
  "\u0644\u0627\u0639\u0628": {
    tag: "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0644\u0627\u0639\u0628\u064A\u0646",
    subtitle: "\u0627\u0644\u0628\u062F\u0627\u064A\u0629 | \u0627\u0644\u0645\u0633\u064A\u0631\u0629 | \u0627\u0644\u0645\u062D\u0637\u0627\u062A | \u0627\u0644\u0625\u0631\u062B",
    schema: "Person",
    hero: (name) => `\u0645\u0633\u064A\u0631\u0629 ${name}`,
    angle: "\u064A\u0642\u0631\u0623 \u0645\u0633\u064A\u0631\u0629 \u0627\u0644\u0644\u0627\u0639\u0628 \u0648\u0645\u062D\u0637\u0627\u062A\u0647 \u0648\u062F\u0648\u0631\u0647 \u0627\u0644\u0643\u0631\u0648\u064A\u060C \u0645\u0639 \u0627\u0644\u062A\u0645\u064A\u064A\u0632 \u0628\u064A\u0646 \u0627\u0644\u0648\u0627\u0642\u0639\u0629 \u0627\u0644\u0645\u0648\u062B\u0642\u0629 \u0648\u062F\u0644\u0627\u0644\u062A\u0647\u0627 \u0627\u0644\u062A\u062D\u0631\u064A\u0631\u064A\u0629.",
    accent: "#73a7f2",
    accent2: "#bed7ff"
  },
  "\u0645\u062F\u0631\u0628": {
    tag: "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0645\u062F\u0631\u0628\u064A\u0646",
    subtitle: "\u0627\u0644\u0628\u062F\u0627\u064A\u0629 | \u0627\u0644\u0641\u0631\u0642 | \u0627\u0644\u0641\u0644\u0633\u0641\u0629 | \u0627\u0644\u0625\u0631\u062B",
    schema: "Person",
    hero: (name) => `${name}: \u0627\u0644\u0645\u0633\u064A\u0631\u0629 \u0627\u0644\u062A\u062F\u0631\u064A\u0628\u064A\u0629`,
    angle: "\u064A\u0631\u0643\u0632 \u0639\u0644\u0649 \u0645\u0633\u064A\u0631\u0629 \u0627\u0644\u0645\u062F\u0631\u0628 \u0648\u0645\u062D\u0637\u0627\u062A\u0647 \u0648\u0623\u062B\u0631\u0647 \u0627\u0644\u0643\u0631\u0648\u064A\u060C \u062F\u0648\u0646 \u0646\u0633\u0628\u0629 \u0623\u0641\u0643\u0627\u0631 \u0623\u0648 \u0625\u0646\u062C\u0627\u0632\u0627\u062A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629 \u0641\u064A \u0627\u0644\u0645\u0635\u062F\u0631.",
    accent: "#b69ae7",
    accent2: "#ddcefa"
  },
  "\u0642\u0635\u0629": {
    tag: "\u0642\u0635\u0635 \u0643\u0631\u0648\u064A\u0629 \u062A\u0627\u0631\u064A\u062E\u064A\u0629",
    subtitle: "\u0627\u0644\u0648\u0627\u0642\u0639\u0629 | \u0627\u0644\u0633\u064A\u0627\u0642 | \u0627\u0644\u062A\u0641\u0627\u0635\u064A\u0644 | \u0627\u0644\u0623\u062B\u0631",
    schema: "Event",
    hero: (name) => `${name}: \u0627\u0644\u0642\u0635\u0629 \u0648\u0627\u0644\u0633\u064A\u0627\u0642`,
    angle: "\u064A\u0639\u064A\u062F \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0648\u0627\u0642\u0639\u0629 \u0648\u0633\u064A\u0627\u0642\u0647\u0627 \u0648\u062A\u0641\u0627\u0635\u064A\u0644\u0647\u0627 \u0643\u064A \u064A\u0641\u0647\u0645 \u0627\u0644\u0642\u0627\u0631\u0626 \u0645\u0627 \u062D\u062F\u062B \u0648\u0644\u0645\u0627\u0630\u0627 \u0628\u0642\u064A\u062A \u0645\u062D\u0637\u0629 \u0645\u0624\u062B\u0631\u0629 \u0641\u064A \u0627\u0644\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0643\u0631\u0648\u064A\u0629.",
    accent: "#e49a64",
    accent2: "#f4c9a5"
  }
};
var HISTORY_CLUB_COLORS = {
  "\u0631\u064A\u0627\u0644 \u0645\u062F\u0631\u064A\u062F": ["#d4af37", "#f1d36a"],
  "\u0628\u0631\u0634\u0644\u0648\u0646\u0629": ["#7aa7ff", "#c2d4ff"],
  "\u0644\u064A\u0641\u0631\u0628\u0648\u0644": ["#e66f75", "#f3b0b4"],
  "\u0623\u064A\u0627\u0643\u0633 \u0623\u0645\u0633\u062A\u0631\u062F\u0627\u0645": ["#e77777", "#f4bcbc"],
  "\u0645\u0648\u0644\u0648\u062F\u064A\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631": ["#69c788", "#b5e8c5"],
  "\u0634\u0628\u064A\u0628\u0629 \u0627\u0644\u0642\u0628\u0627\u0626\u0644": ["#76c893", "#c0ebd0"],
  "\u0648\u0641\u0627\u0642 \u0633\u0637\u064A\u0641": ["#d7dce3", "#ffffff"],
  "\u0627\u0644\u0646\u0627\u062F\u064A \u0627\u0644\u0623\u0647\u0644\u064A": ["#e46c72", "#f2b2b5"],
  "\u0646\u0627\u062F\u064A \u0628\u0648\u0631\u062A\u0648": ["#68a8ec", "#bfdcff"],
  "\u0646\u0627\u062F\u064A \u0628\u0646\u0641\u064A\u0643\u0627": ["#e47777", "#f3bcbc"]
};
function historyDesign(topic) {
  const base = HISTORY_TYPE_DESIGN[topic.type] || HISTORY_TYPE_DESIGN["\u0642\u0635\u0629"];
  const colors = HISTORY_CLUB_COLORS[topic.name] || [base.accent, base.accent2];
  return { ...base, accent: colors[0], accent2: colors[1] };
}
function imageFigure(image, topic, index) {
  const alt = cleanText(image.alt || `\u0635\u0648\u0631\u0629 ${index} \u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u0640 ${topic.name}`).slice(0, 220);
  const credit = image.sourceUrl ? ` <a href="${escapeAttr(image.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(image.sourceTitle || image.publisher || "\u0627\u0644\u0645\u0635\u062F\u0631 \u0627\u0644\u0631\u0633\u0645\u064A")}</a>` : "";
  return `<figure class="history-photo history-photo-${index}"><img src="${escapeAttr(image.url)}" alt="${escapeAttr(alt)}" loading="lazy" decoding="async" width="1200" height="675"><figcaption>${escapeHtml(alt)}${credit}</figcaption></figure>`;
}
var HISTORY_ACHIEVEMENT_HEADING = /إنجاز|ألقاب|القاب|بطولات|جوائز|تكريم|honou?rs|achievements?|trophies|titles|awards|recognition|legacy/i;
var HISTORY_EVENT_HEADING = /أحداث|احداث|محطات|محطة|مسيرة|تسلسل|تاريخ|timeline|milestones?|events?|career|history|campaign|journey/i;
var HISTORY_ACHIEVEMENT_SENTENCE = /توج|فاز|يفوز|أحرز|احرز|حقق|نال|حصد|فوز|لقب|بطولة|جائزة|won|win|winner|lifted|claimed|secured|achieved|honou?r|trophy|title|award/i;
var HISTORY_EVENT_SENTENCE = /\b(?:1[0-9]{3}|20[0-9]{2})\b|year|season|when|after|before|joined|became|moved|played|match|final|التحق|انتقل|شارك|لعب|أصبح|بدأ|تولى|قاد|حدث|وقع|جرى|أقيم|انتهى|سجل|اعتزل/i;
var HISTORY_CARD_META = /دفتر الوقائع|تعليمات الكتابة|عدد الكلمات|كلمة في الملف|محاور تحريرية|فقرات/i;
function historySentences(value) {
  return cleanText(String(value || "").replace(/\*\*/g, "")).split(/(?<=[.!؟])\s+/).map((x) => x.trim()).filter((x) => x.length >= 25 && !HISTORY_CARD_META.test(x));
}
function historyClip(value) {
  const text = String(value || "").trim();
  if (text.length <= 190) return text;
  const cut = text.slice(0, 188);
  return cut.slice(0, Math.max(80, cut.lastIndexOf(" "))) + "\u2026";
}
function historyHighlights(content) {
  const sections = [];
  let current = { heading: "", texts: [] };
  sections.push(current);
  for (const block of parseBlocks(content)) {
    if (block.kind === "h2" || block.kind === "h3") {
      current = { heading: block.text, texts: [] };
      sections.push(current);
    } else if (block.kind === "p" || block.kind === "quote") {
      current.texts.push(block.text);
    }
  }
  const withSentences = sections.map((section) => ({
    ...section,
    sentences: section.texts.flatMap(historySentences)
  }));
  const allSentences = withSentences.flatMap((section) => section.sentences);
  const achievements = [], events = [], used = /* @__PURE__ */ new Set();
  const add = (target, sentence) => {
    if (target.length >= 3) return;
    const key = normalized(sentence).replace(/\s+/g, " ");
    if (!key || used.has(key)) return;
    used.add(key);
    target.push(historyClip(sentence));
  };
  const addPreferred = (target, sentences, preferred) => {
    sentences.filter((x) => preferred.test(x)).forEach((x) => add(target, x));
    if (target.length < 3) sentences.forEach((x) => add(target, x));
  };
  const achievementSections = withSentences.filter((x) => HISTORY_ACHIEVEMENT_HEADING.test(x.heading));
  for (const section of achievementSections) addPreferred(achievements, section.sentences, HISTORY_ACHIEVEMENT_SENTENCE);
  if (!achievements.length) allSentences.filter((x) => HISTORY_ACHIEVEMENT_SENTENCE.test(x)).forEach((x) => add(achievements, x));
  const exactEventSections = withSentences.filter((x) => /أحداث|احداث|events?|timeline/i.test(x.heading) && !HISTORY_ACHIEVEMENT_HEADING.test(x.heading));
  const eventSections = exactEventSections.length ? exactEventSections : withSentences.filter((x) => HISTORY_EVENT_HEADING.test(x.heading) && !HISTORY_ACHIEVEMENT_HEADING.test(x.heading));
  for (const section of eventSections) addPreferred(events, section.sentences, HISTORY_EVENT_SENTENCE);
  if (!events.length) allSentences.filter((x) => HISTORY_EVENT_SENTENCE.test(x)).forEach((x) => add(events, x));
  return { achievements, events };
}
function historyTopicCards(content) {
  const highlights = historyHighlights(content);
  const cards = [
    { title: "\u0627\u0644\u0625\u0646\u062C\u0627\u0632\u0627\u062A", items: highlights.achievements },
    { title: "\u0627\u0644\u0623\u062D\u062F\u0627\u062B", items: highlights.events }
  ];
  const used = /* @__PURE__ */ new Set([...highlights.achievements, ...highlights.events]);
  const sections = [];
  let current = { heading: "", texts: [] };
  sections.push(current);
  for (const block of parseBlocks(content)) {
    if (block.kind === "h2" || block.kind === "h3") {
      current = { heading: block.text, texts: [] };
      sections.push(current);
    } else if (block.kind === "p" || block.kind === "quote") {
      current.texts.push(block.text);
    }
  }
  for (const section of sections) {
    if (cards.length >= 6) break;
    const heading = cleanText(section.heading).replace(/\*\*/g, "").trim();
    if (!heading || /مدخل|مقدمة|خاتمة|خلاصة|introduction|conclusion|summary/i.test(heading)) continue;
    const items = [];
    for (const sentence of section.texts.flatMap(historySentences)) {
      const clipped = historyClip(sentence);
      if (used.has(clipped)) continue;
      used.add(clipped);
      items.push(clipped);
      if (items.length === 2) break;
    }
    if (items.length) cards.push({ title: historyClip(heading).slice(0, 70), items });
  }
  return cards.slice(0, 6);
}
function historyCard(title, items, fallback) {
  const values = items.length ? items : [fallback];
  return `<div class="club-stat club-fact"><h2>${escapeHtml(title)}</h2><ul>${values.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></div>`;
}
function buildArticleHtml({ topic, title, content, images, sources = [] }) {
  const photos = (images || []).filter((image) => image && image.url).slice(0, HISTORY_CFG.imageCount);
  if (photos.length !== HISTORY_CFG.imageCount) {
    throw new Error(`\u0627\u0644\u0642\u0627\u0644\u0628 \u064A\u062D\u062A\u0627\u062C ${HISTORY_CFG.imageCount} \u0635\u0648\u0631 \u0645\u0631\u062A\u0628\u0637\u0629\u061B \u0627\u0644\u0645\u062A\u0627\u062D ${photos.length}.`);
  }
  const design = historyDesign(topic);
  const discoveryMeta = topic.discoveryKey ? `<meta content="${escapeAttr(topic.discoveryKey)}" itemprop="identifier"><meta content="${escapeAttr((topic.discoveryAnchors || []).join(","))}" itemprop="keywords">` : "";
  const blocks = parseBlocks(content);
  const paragraphCount = blocks.filter((x) => x.kind === "p").length;
  const thirdAfter = Math.max(3, Math.ceil(paragraphCount * 0.65));
  const topicCards = historyTopicCards(content);
  const heroCredit = photos[0].sourceUrl ? `<p class="history-hero-credit">\u0635\u0648\u0631\u0629 \u0627\u0644\u063A\u0644\u0627\u0641: <a href="${escapeAttr(photos[0].sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(photos[0].sourceTitle || photos[0].publisher || "\u0627\u0644\u0645\u0635\u062F\u0631 \u0627\u0644\u0631\u0633\u0645\u064A")}</a></p>` : "";
  const officialSources = [];
  const seenSources = /* @__PURE__ */ new Set();
  for (const source of sources || []) {
    const url = String(source?.url || "").trim();
    if (!/^https:\/\//i.test(url) || seenSources.has(url)) continue;
    seenSources.add(url);
    officialSources.push({ url, title: cleanText(source.title || source.publisher || "\u0645\u0635\u062F\u0631 \u0631\u0633\u0645\u064A").slice(0, 220) });
  }
  let paragraphs = 0, secondInserted = false, thirdInserted = false;
  let html = `<!-- KOROVA_ORIGINAL_V1 --><!-- KOROVA_HISTORY_V2 --><article class="korova-club-report" dir="rtl" lang="ar" itemscope itemtype="https://schema.org/${design.schema}" style="--accent:${design.accent};--accent2:${design.accent2};--dark:#08090c;--card:#111318;--soft:#191c23;"><meta content="${escapeAttr(topic.name)}" itemprop="name"><meta content="${escapeAttr(title)}" itemprop="headline">${discoveryMeta}<style>.korova-club-report{max-width:1000px;margin:auto;background:var(--dark);color:#edf0f5;font-family:Arial,Tahoma,sans-serif;border-radius:18px;overflow:hidden}.korova-club-report *{box-sizing:border-box}.korova-club-report .club-hero{background:linear-gradient(135deg,#15130b,#403512,#090b0f);padding:15px}.korova-club-report .club-hero figure{height:420px;margin:0;border-radius:18px;overflow:hidden;position:relative;background:#111318}.korova-club-report .club-hero img{width:100%;height:100%;object-fit:cover;object-position:center 30%;display:block}.korova-club-report .club-overlay{position:absolute;right:0;bottom:0;left:0;padding:70px 40px 35px;background:linear-gradient(to top,rgba(3,4,6,.98),transparent)}.korova-club-report .club-tag{display:inline-block;background:var(--accent);color:#19150a;padding:5px 16px;border-radius:20px;font-size:13px;font-weight:bold}.korova-club-report .club-overlay h1{font-size:44px;line-height:1.3;color:#fff;margin:12px 0 5px}.korova-club-report .club-sub{color:var(--accent2);font-size:18px;font-weight:bold;margin:0}.korova-club-report .club-body{padding:35px}.korova-club-report .club-stats{display:grid;grid-template-columns:repeat(2,1fr);gap:15px}.korova-club-report .club-stat{background:linear-gradient(145deg,#292312,#13151b);border:1px solid #63542c;border-radius:16px;padding:21px 18px;text-align:right}.korova-club-report .club-stat b{display:block;font-size:31px;color:var(--accent2)}.korova-club-report .club-stat span{display:block;color:#fff;font-size:13px;font-weight:bold;margin-top:5px}.korova-club-report .club-stat h2{color:var(--accent2);font-size:21px;margin:0 0 14px;border-right:4px solid var(--accent);padding-right:10px}.korova-club-report .club-stat ul{list-style:none;padding:0;margin:0}.korova-club-report .club-stat li{color:#f2f3f5;font-size:14px;line-height:1.85;margin:0 0 10px;padding-right:12px;border-right:2px solid #4b4230}.korova-club-report .club-stat li:last-child{margin-bottom:0}.korova-club-report .club-info{display:grid;grid-template-columns:.8fr 1.2fr;gap:20px;margin:30px 0}.korova-club-report .club-box{background:var(--card);border:1px solid #30343d;border-radius:18px;padding:25px}.korova-club-report .club-box h2{color:var(--accent2);font-size:22px;margin:0 0 18px;border-right:4px solid var(--accent);padding-right:12px}.korova-club-report dt{color:#9d9b90;font-size:13px;margin-top:9px}.korova-club-report dd{color:#fff;margin:0}.korova-club-report .club-box p{line-height:1.9;margin:0}.korova-club-report .club-content{max-width:900px;margin:auto;font-size:16px;line-height:2.12}.korova-club-report .club-content h2{font-size:28px;line-height:1.5;color:var(--accent2);border-right:5px solid var(--accent);padding-right:15px;margin:42px 0 18px}.korova-club-report .club-content h3{font-size:21px;line-height:1.5;color:#fff;margin:32px 0 14px}.korova-club-report .club-content p{margin:0 0 24px}.korova-club-report .club-highlight{background:linear-gradient(90deg,rgba(212,175,55,.03),rgba(212,175,55,.12));border-right:3px solid var(--accent);border-radius:12px;padding:20px;margin:0 0 24px}.korova-club-report .history-photo{margin:28px 0;border-radius:16px;overflow:hidden;background:var(--card);border:1px solid #30343d}.korova-club-report .history-photo img{width:100%;height:360px;object-fit:cover;object-position:center 30%;display:block}.korova-club-report .history-photo figcaption{padding:10px 14px;color:#c6c9d1;font-size:13px;text-align:center}.korova-club-report .history-photo figcaption a,.korova-club-report .history-hero-credit a,.korova-club-report .history-references a{color:var(--accent2);text-decoration:underline}.korova-club-report .history-hero-credit{margin:10px 4px 0;color:#c6c9d1;font-size:12px;text-align:left}.korova-club-report .history-references{margin:36px 0 0;padding:22px;background:var(--card);border:1px solid #30343d;border-radius:16px}.korova-club-report .history-references h2{margin:0 0 14px;color:var(--accent2);font-size:21px}.korova-club-report .history-references ol{margin:0;padding-right:22px}.korova-club-report .history-references li{margin:0 0 10px;line-height:1.8}@media(max-width:760px){.korova-club-report .club-hero{padding:10px}.korova-club-report .club-hero figure{height:310px}.korova-club-report .club-overlay{padding:60px 20px 24px}.korova-club-report .club-overlay h1{font-size:32px}.korova-club-report .club-sub{font-size:15px}.korova-club-report .club-body{padding:20px}.korova-club-report .club-stats{grid-template-columns:1fr;gap:10px}.korova-club-report .club-stat{padding:15px 8px}.korova-club-report .club-stat b{font-size:25px}.korova-club-report .club-info{grid-template-columns:1fr}.korova-club-report .club-content h2{font-size:23px}.korova-club-report .history-photo img{height:250px}}@media(max-width:380px){.korova-club-report .club-stats{grid-template-columns:1fr}.korova-club-report .club-overlay h1{font-size:27px}}</style><header class="club-hero"><figure><img src="${escapeAttr(photos[0].url)}" alt="${escapeAttr(cleanText(photos[0].alt || `\u0635\u0648\u0631\u0629 \u0631\u0626\u064A\u0633\u064A\u0629 \u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u0640 ${topic.name}`).slice(0, 220))}" decoding="async" itemprop="image" loading="eager" width="1200" height="675"><div class="club-overlay"><span class="club-tag">KOROVA | ${escapeHtml(design.tag)}</span><h1 itemprop="name">${escapeHtml(design.hero(topic.name))}</h1><p class="club-sub">${escapeHtml(design.subtitle)}</p></div></figure>${heroCredit}</header><section class="club-body"><div class="club-stats">${topicCards.map((card) => historyCard(card.title, card.items, "\u0645\u062D\u0637\u0627\u062A \u0645\u0648\u062B\u0642\u0629 \u0641\u064A \u0645\u062A\u0646 \u0627\u0644\u0645\u0644\u0641.")).join("")}</div><main class="club-content">`;
  const addSecond = () => {
    if (!secondInserted) {
      html += imageFigure(photos[1], topic, 2);
      secondInserted = true;
    }
  };
  const addThird = () => {
    if (!thirdInserted) {
      html += imageFigure(photos[2], topic, 3);
      thirdInserted = true;
    }
  };
  for (const block of blocks) {
    if (block.kind === "h2") html += `<h2>${escapeHtml(block.text)}</h2>`;
    else if (block.kind === "h3") html += `<h3>${escapeHtml(block.text)}</h3>`;
    else if (block.kind === "quote") html += `<blockquote class="club-highlight">${richText(block.text)}</blockquote>`;
    else {
      paragraphs++;
      html += `<p>${richText(block.text)}</p>`;
      if (paragraphs === 1) addSecond();
      if (paragraphs === thirdAfter) addThird();
    }
  }
  addSecond();
  addThird();
  if (officialSources.length) {
    html += `<aside class="history-references" aria-label="\u0627\u0644\u0645\u0635\u0627\u062F\u0631 \u0627\u0644\u0631\u0633\u0645\u064A\u0629"><h2>\u0627\u0644\u0645\u0635\u0627\u062F\u0631 \u0627\u0644\u0631\u0633\u0645\u064A\u0629</h2><ol>${officialSources.map((source) => `<li><a href="${escapeAttr(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.title)}</a></li>`).join("")}</ol></aside>`;
  }
  html += `</main></section></article>`;
  return html;
}
var HISTORY_LEGACY_VISIBLE = /كلمة في الملف|صور مرتبطة|محاور تحريرية|>\s*فقرات\s*<\/span>|بطاقة الملف|زاوية القراءة|class=["'][^"']*history-source(?:["'\s]|$)|class=["'][^"']*club-info/i;
function historyAttr(tag, name) {
  const match = String(tag || "").match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, "i"));
  return match ? match[1] : "";
}
function historyDecode(value) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "\xAB", raquo: "\xBB", ndash: "\u2013", mdash: "\u2014", hellip: "\u2026" };
  return String(value || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity) => {
    if (entity[0] !== "#") return named[entity.toLowerCase()] ?? whole;
    const hex = entity[1].toLowerCase() === "x";
    const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (!Number.isFinite(code) || code < 0 || code > 1114111) return whole;
    try {
      return String.fromCodePoint(code);
    } catch {
      return whole;
    }
  });
}
function historyFragmentText(value) {
  const withMarkdown = String(value || "").replace(/<br\s*\/?>/gi, " ").replace(/<strong\b[^>]*>([\s\S]*?)<\/strong>/gi, "**$1**").replace(/<[^>]+>/g, "");
  return cleanText(historyDecode(withMarkdown));
}
function historyMeta(html, property) {
  for (const match of String(html || "").matchAll(/<meta\b[^>]*>/gi)) {
    if (historyAttr(match[0], "itemprop") === property) return historyDecode(historyAttr(match[0], "content")).trim();
  }
  return "";
}
function historyImageUrl(tag) {
  return historyDecode(historyAttr(tag, "src")).trim();
}
function historyExistingType(html, name) {
  const known = HISTORY_TOPICS.find((topic) => entityKey(topic.name) === entityKey(name));
  if (known) return known;
  const typeMatch = String(html || "").match(/<dt>\s*النوع\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/i);
  const value = historyFragmentText(typeMatch?.[1] || "");
  const type = /مدرب/.test(value) ? "\u0645\u062F\u0631\u0628" : /لاعب/.test(value) ? "\u0644\u0627\u0639\u0628" : /نادي|أندية/.test(value) ? "\u0646\u0627\u062F\u064A" : /بطولة/.test(value) ? "\u0628\u0637\u0648\u0644\u0629" : "\u0642\u0635\u0629";
  return { name, type };
}
function historyHtmlNeedsRepair(html) {
  const value = String(html || "");
  if (!/KOROVA_HISTORY_V[12]|KOROVA_ORIGINAL_V1/.test(value) || !/korova-club-report/.test(value)) return false;
  return !/KOROVA_HISTORY_V2/.test(value) || HISTORY_LEGACY_VISIBLE.test(value);
}
function extractHistoryArticle(html) {
  const value = String(html || "");
  const name = historyMeta(value, "name");
  const title = historyMeta(value, "headline") || name;
  if (!name || !title) throw new Error("\u062A\u0639\u0630\u0631 \u0627\u0633\u062A\u062E\u0631\u0627\u062C \u0645\u0648\u0636\u0648\u0639 \u0648\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0645\u0642\u0627\u0644 \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u064A.");
  const topic = historyExistingType(value, name);
  const hero = value.match(/<header\b[^>]*class=["'][^"']*club-hero[^"']*["'][^>]*>([\s\S]*?)<\/header>/i)?.[1] || "";
  const heroImage = hero.match(/<img\b[^>]*>/i)?.[0];
  const photoImages = [...value.matchAll(/<figure\b[^>]*class=["'][^"']*history-photo[^"']*["'][^>]*>([\s\S]*?)<\/figure>/gi)].map((match) => match[1].match(/<img\b[^>]*>/i)?.[0] || "");
  let urls = [heroImage || "", ...photoImages].filter(Boolean).map(historyImageUrl).filter(Boolean);
  if (new Set(urls).size !== 3) {
    urls = [...value.matchAll(/<img\b[^>]*>/gi)].map((match) => historyImageUrl(match[0])).filter(Boolean);
  }
  urls = [...new Set(urls)].slice(0, 3);
  if (urls.length !== 3) throw new Error(`\u0627\u0644\u0635\u0648\u0631 \u0627\u0644\u0645\u0648\u062C\u0648\u062F\u0629 \u0641\u064A \u0627\u0644\u0645\u0642\u0627\u0644 \u0627\u0644\u0642\u062F\u064A\u0645 ${urls.length}/3\u061B \u0644\u0645 \u064A\u062A\u063A\u064A\u0631 \u0627\u0644\u0645\u0642\u0627\u0644.`);
  const main2 = value.match(/<main\b[^>]*class=["'][^"']*club-content[^"']*["'][^>]*>([\s\S]*?)<\/main>/i)?.[1];
  if (!main2) throw new Error("\u062A\u0639\u0630\u0631 \u0627\u0633\u062A\u062E\u0631\u0627\u062C \u0645\u062A\u0646 \u0627\u0644\u0645\u0642\u0627\u0644 \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u064A\u061B \u0644\u0645 \u064A\u062A\u063A\u064A\u0631 \u0627\u0644\u0645\u0642\u0627\u0644.");
  const withoutPhotos = main2.replace(/<figure\b[\s\S]*?<\/figure>/gi, "");
  const lines = [];
  for (const match of withoutPhotos.matchAll(/<(h2|h3|p|blockquote)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
    if (/history-source/i.test(match[2])) continue;
    const textValue = historyFragmentText(match[3]);
    if (!textValue) continue;
    const kind = match[1].toLowerCase();
    lines.push(kind === "h2" ? "## " + textValue : kind === "h3" ? "### " + textValue : kind === "blockquote" ? "> " + textValue : textValue);
  }
  const content = lines.join("\n").trim();
  if (lines.length < 3 || wordCount(content) < 40) throw new Error("\u0627\u0644\u0645\u062A\u0646 \u0627\u0644\u0645\u0633\u062A\u062E\u0631\u062C \u0642\u0635\u064A\u0631 \u0623\u0648 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u061B \u0644\u0645 \u064A\u062A\u063A\u064A\u0631 \u0627\u0644\u0645\u0642\u0627\u0644.");
  return { topic, title, content, images: urls.map((url) => ({ url })) };
}
function repairHistoryHtml(html) {
  const value = String(html || "");
  if (!historyHtmlNeedsRepair(value)) return { changed: false, html: value };
  const extracted = extractHistoryArticle(value);
  const next = buildArticleHtml(extracted);
  if (HISTORY_LEGACY_VISIBLE.test(next) || !/KOROVA_HISTORY_V2/.test(next)) {
    throw new Error("\u0641\u0634\u0644 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u0642\u0627\u0644\u0628 \u0627\u0644\u062C\u062F\u064A\u062F\u061B \u0644\u0645 \u064A\u062A\u063A\u064A\u0631 \u0627\u0644\u0645\u0642\u0627\u0644.");
  }
  if ((next.match(/<img\b/g) || []).length !== 3) throw new Error("\u0627\u0644\u0642\u0627\u0644\u0628 \u0627\u0644\u062C\u062F\u064A\u062F \u0644\u0627 \u064A\u062D\u062A\u0648\u064A \u062B\u0644\u0627\u062B \u0635\u0648\u0631\u061B \u0644\u0645 \u064A\u062A\u063A\u064A\u0631 \u0627\u0644\u0645\u0642\u0627\u0644.");
  return { changed: next !== value, html: next, words: wordCount(extracted.content), topic: extracted.topic.name };
}

// worker/history-discovery.mjs
var FIFA_INDEX = "https://inside.fifa.com/sitemaps/sitemapindex";
var UEFA_INDEX = "https://www.uefa.com/sitemap/news/index.xml";
var CAF_SEARCH = "https://www.cafonline.com/umbraco/api/Search/Search";
var CAF_PROBES = Object.freeze(["history", "legend", "anniversary", "classic", "coach", "manager", "tactician", "club", "club history", "remembering", "farewell", "air disaster", "plane crash", "stadium tragedy", "football war"]);
var CAF_ENTITY_PROBES = Object.freeze(["Mazembe", "Pirates", "Kaizer Chiefs", "FUS Rabat", "USM Alger", "Pyramids", "Raja", "Wydad", "Esperance", "Sundowns", "Simba", "Yanga", "Berkane", "Hossam Hassan", "Kwesi Appiah", "Lamine Ndiaye", "Mosimane"]);
var UEFA_SECTIONS = /(?:uefachampionsleague|uefaeuropaleague|uefanationsleague|uefasupercup|womenschampionsleague|womenseuro|uefaeuro|euro2020|euro2024)\.xml$/i;
var OFFICIAL_HOST = /^(?:inside\.fifa\.com|www\.inside\.fifa\.com|www\.uefa\.com|uefa\.com|www\.cafonline\.com|cafonline\.com)$/i;
var HISTORY_MARK = /history|historic|legend|classic|greatest|remember|anniversary|obituary|tribute|profile|vintage|retro|archive|rewind|throwback|golden[ -]generation|century|farewell|legacy|memory|memories|pioneer|icon|story|record|immortal|hero|tragedy|disaster|scandal/i;
var HISTORY_STRONG = /history|historic|legend|classic|greatest|remember|anniversary|obituary|tribute|vintage|retro|archive|rewind|throwback|golden[ -]generation|century|farewell|pioneer|immortal|tragedy|disaster|scandal/i;
var CURRENT_OR_ADMIN = /tickets?|fixtures?|matchday|squads?|line[ -]?ups?|qualification|qualifiers?|preliminary|draw(?:ing)?|president|infantino|council|disciplinary|volunteer|sustainability|financial|ranking|vote|voting|media[ -]release|calendar|workshop|partnership|sponsor|broadcast|fifa[ -]plus|refereeing|laws[ -]of[ -]the[ -]game/i;
var NOT_RETROSPECTIVE = /make(?:[ -][a-z0-9]+){0,3}[ -]history|making[ -]history|history[ -]making|history[ -]in[ -]the[ -]making|history[ -]beckons|history[ -]up[ -]for[ -]grabs|history[ -]on[ -]the[ -]line|close[ -]in[ -]on[ -]history|set[ -]to[ -]make[ -]history|crash[ -]out|crash[ -]course/i;
var HARD_EXCLUDE = /podcast|esports|fifae|eworld|gaming|prizes?|rankings?|high[ -]profile|friendly|inaugurat|set[ -]to[ -]play|will[ -](?:play|host)|preview|build[ -]up|kicks?[ -]off|countdown|one[ -]year[ -]to[ -]go|fifa[ -]forward|prepare|preparation|belgium[ -]test|squads?|fixtures?|matchday|qualification|qualifiers?|preliminary|days?[ -]to[ -]go|road[ -]to|campaign|key[ -]players|what['’]s[ -]next|first[ -]leg|semi[s]?|final[ -]four|progress/i;
var COACH_MARK = /coach|manager|tactician|coaching|dugout|trainer|technical[ -]director|head[ -]coach/i;
var COACH_TITLE_MARK = /coach|manager|tactician|dugout|trainer|technical[ -]director|head[ -]coach/i;
var COACH_DESCRIPTION_MARK = /\b(?:head[ -]coach|coach|manager|tactician|coaching[ -]career)\b/i;
var COACH_SUPPORT_MARK = /coach|manager|tactician|profile|career|appointed|appointment|replaces|part[ -]ways|contract|know[ -]the[ -]coach|from[ -]late[ -]start/i;
var PLAYER_MARK = /classic[ -]player|player|striker|goalkeeper|midfielder|defender|forward|winger|playmaker|captain|scorer|goal[ -]king|golden[ -]boot|ballon[ -]d|legend|icon|star|hero|farewell|retir|passes[ -]away|obituary/i;
var TOURNAMENT_MARK = /world[ -]?cup|champions[ -]?league|europa[ -]?league|european[ -]?cup|uefa[ -]?euro|\beuro[ -]?\d{2,4}\b|copa[ -]?america|africa[ -]?cup|afcon|tournament|championship|competition|confederations[ -]?cup|club[ -]?world[ -]?cup|olympic/i;
var CLUB_MARK = /club[ -]?facts|club[ -]?history|football[ -]?club|(?:^|[-/\s])fc(?:[-/\s]|$)|\bclubs?\b|real[ -]madrid|barcelona|liverpool|ajax|bayern|manchester[ -](?:united|city)|juventus|inter|milan|benfica|porto|celtic|arsenal|chelsea|tottenham|roma|lazio|napoli|sevilla|villarreal|atletico|dortmund|paris[ -]saint|river[ -]plate|boca|flamengo|palmeiras|santos|al[ -]ahly|zamalek|es[ -]setif|mouloudia|kabylie|sundowns|widad|raja|esperance|mazembe|horoya|simba|yanga|orlando|kaizer|chiefs|pirates/i;
var DATABASE_PAGE = /\/history\/(?:clubs?|teams?|players?|rankings?|h2h|video|winners|seasons)(?:\/|$)/i;
var CLUB_HISTORY_MARK = /club(?:['’]s)?[ -]history|history[ -]of[ -](?:the[ -])?club/i;
var SHORT_ENTITY_TOKENS = /* @__PURE__ */ new Set(["fus", "usm", "tp"]);
var STRONG_PLAYER_MARK = /goalkeeper|striker|midfielder|defender|forward|winger|playmaker|captain|scorer|greatest[ -]goal|goal[ -]scorer|retirement|retired|his[ -]career|her[ -]career|he[ -](?:scored|played|made|became)|she[ -](?:scored|played|made|became)/i;
var MATCH_STORY_MARK = /comeback|superclasico|agony|ecstasy|rebound|thriller|thrilling|match|final|beat|clash|showdown|against|derby|rivals|face|wins?|won|victory|defeat|draw|triumph|opening[ -]day|group[ -]stage|goals[ -]scored|v[ -]|\bvs\b/i;
var COMPILATION_MARK = /greatest[ -]goals\b|best[ -]goals\b|goals[ -]of[ -]the|top[ -]goals\b|goal[ -]compilation/i;
var CLUB_RETROSPECTIVE_MARK = /history|anniversary|century|legacy|origins|evolution|records?/i;
var PERSON_ACTION_MARK = /^[a-z0-9à-ÿ]+[ -](?:writes|makes|says|reveals|reflects|remembers|turns|returns|scores)\b/i;
var EXCEPTIONAL_MARK = /hillsborough|heysel|superga|calciopoli|football[ -]war|war[ -]football|air[ -](?:disaster|tragedy|crash)|plane[ -]crash|stadium[ -](?:disaster|tragedy)|(?:disaster|tragedy)[ -](?:victims?|deaths?)|flowers[ -]manchester/i;
var STOP_WORDS = new Set(`about after again against all also and are because been before being between both but can could did does down during each few for from further had has have having her here hers herself him himself his how into its itself just more most other our ours ourselves out over own same she should some such than that the their theirs them themselves then there these they this those through too under until very was were what when where which while who whom why with would you your yours yourself yourselves
football soccer fifa uefa caf world cup champion champions league final finals match matches team teams player players coach coaches history historic historical legend legendary classic greatest story stories record records profile profiles icon iconic hero heroes game games season seasons year years official news article articles read more video videos photo photos gallery galleries tournament tournaments competition competitions championship championships international national association associations fifas uefas inside http https com www newsid html live editor pick picks day days time times first second third best top new latest former former's world\u2019s world\u2019s
africa african europe european europa america american asia asian mens womens women men under senior fifa+ fifa-world-cup uefa-champions-league uefachampionsleague uefaeuropaleague uefaeuro uefaconferenceleague cafonline clubs club players coaches tournaments competitions classics classic legends legend teams team history historic story stories record records profile profiles icon iconic hero heroes tragedy tragedies disaster disasters scandal scandals farewell memory memories legacy pioneer pioneers pioneering greatest century tribute tributes obituary obituaries remember remembering anniversary vintage retro archive rewind throwback immortal fare thee well fond created writes write seeking making eyeing stage biggest holder holders bury fairytale spurs statement president infantino victims victim stadium pays conveys condolences condolence families family visit visits occurred stampede crashed carrying painful shocked darkest moment remains till tuesday april entire coast qualifier qualifying fans people lives deceased report receives homes home support safety overhaul plane motsepe release trag visited gianni celebrate chapter wednesday march become became returns return shot aims glory glories revive close plans proud state university moscow finalists living headline launches strategy conference knockouts finally took pharaohs rewriting ghanaian amid connecting eagerly alight anticipated fixtures calendar saturday secured winning place unaf ways part giants beautiful exclusive unveiled`.split(/\s+/).filter(Boolean));
function decodeXml(value) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return String(value || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]+);/gi, (all, entity) => {
    if (named[entity.toLowerCase()]) return named[entity.toLowerCase()];
    const hex = entity[1]?.toLowerCase() === "x";
    const number = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (!Number.isFinite(number) || number < 0 || number > 1114111) return all;
    try {
      return String.fromCodePoint(number);
    } catch {
      return all;
    }
  }).trim();
}
function canonicalUrl(value, officialOnly = true) {
  try {
    const url = new URL(decodeXml(value));
    if (officialOnly && !OFFICIAL_HOST.test(url.hostname)) return "";
    if (!/^https?:$/.test(url.protocol)) return "";
    url.protocol = "https:";
    if (url.hostname.toLowerCase() === "www.inside.fifa.com") url.hostname = "inside.fifa.com";
    if (url.hostname.toLowerCase() === "uefa.com") url.hostname = "www.uefa.com";
    if (url.hostname.toLowerCase() === "cafonline.com") url.hostname = "www.cafonline.com";
    url.hash = "";
    return url.href.replace(/\/$/, "");
  } catch {
    return "";
  }
}
function publisherOf(url) {
  if (/fifa\.com/i.test(url)) return "FIFA";
  if (/cafonline\.com/i.test(url)) return "CAF";
  return "UEFA";
}
function lastPathPart(url) {
  try {
    const part = new URL(url).pathname.split("/").filter(Boolean).pop() || "";
    return decodeURIComponent(part).replace(/\.html?$/i, "");
  } catch {
    return "";
  }
}
function slugTitle(url) {
  let value = lastPathPart(url).replace(/^[a-z0-9-]+--/i, "").replace(/-(?:\d{5,}|[a-z]\d{5,})$/i, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  value = value.replace(/^(?:in profile|club facts|legendary moments|classic player)\s*[:\-]?\s*/i, "").trim();
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "Official football history";
}
function cleanTitle(value, url) {
  const title = decodeXml(value).replace(/\s+/g, " ").trim();
  const result = title || slugTitle(url);
  return result.replace(/^(?:live\s+)?(?:in profile|club facts|legendary moments|classic player)\s*[:\-]?\s*/i, "").trim().slice(0, 150);
}
function arabicTitle(entry) {
  if (!entry.arabicUrl) return "";
  try {
    const value = decodeURIComponent(lastPathPart(entry.arabicUrl)).replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
    if (!/[\u0600-\u06ff]/.test(value) || value.length < 4 || value.length > 105) return "";
    return value;
  } catch {
    return "";
  }
}
function folded(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
function tokensFromText(value) {
  return new Set(folded(value).replace(/[^a-z0-9]+/g, " ").split(/\s+/).filter((token) => (token.length >= 4 || /^\d{4}$/.test(token) || SHORT_ENTITY_TOKENS.has(token)) && !STOP_WORDS.has(token) && !/^\d{5,}$/.test(token) && !/^[0-9a-f]{8,}$/.test(token) && !/^\d+(?:st|nd|rd|th)$/.test(token) && (!/^\d+$/.test(token) || /^(?:18|19|20)\d{2}$/.test(token))));
}
function urlTokensOf(entry) {
  return tokensFromText(entry.url);
}
function tokensOf(entry) {
  const tokens = urlTokensOf(entry);
  if (entry.publisher === "CAF") for (const token of tokensFromText(entry.description || "")) tokens.add(token);
  return tokens;
}
function typeOf(entry) {
  const titleText = folded(`${entry.url} ${entry.englishTitle} ${entry.title}`);
  const text = folded(`${titleText} ${entry.description || ""}`);
  if (EXCEPTIONAL_MARK.test(text)) return "\u0642\u0635\u0629";
  if (/\/history\/clubs?\//i.test(titleText)) return "\u0646\u0627\u062F\u064A";
  if (/\/history\/teams?\//i.test(titleText)) return "\u0642\u0635\u0629";
  if (/\/history\/players?\//i.test(titleText)) return "\u0644\u0627\u0639\u0628";
  const descriptionText = folded(entry.description || "");
  if (COACH_TITLE_MARK.test(titleText) || COACH_DESCRIPTION_MARK.test(descriptionText) && !/coaches[ -](?:conference|symposium)|players[ -]and[ -]coaches/i.test(descriptionText)) return "\u0645\u062F\u0631\u0628";
  if (COMPILATION_MARK.test(titleText)) return "\u0642\u0635\u0629";
  if (STRONG_PLAYER_MARK.test(text) || /^[^:]{2,60}:\s*(?:i|my|me|we)\b/i.test(entry.title || "")) return "\u0644\u0627\u0639\u0628";
  if (/team[ -]profile|tournament[ -]profile|everything[ -]you[ -]need[ -]to[ -]know/i.test(titleText)) return "\u0642\u0635\u0629";
  if (PERSON_ACTION_MARK.test(entry.title || "")) return "\u0644\u0627\u0639\u0628";
  if (/farewell|bid[s]?\b/i.test(titleText) && CLUB_MARK.test(titleText) && !/history|anniversary|century|legacy/i.test(titleText)) return "\u0642\u0635\u0629";
  if (CLUB_MARK.test(titleText) && CLUB_RETROSPECTIVE_MARK.test(titleText) && !/against|comeback|superclasico|agony|ecstasy|rebound|thriller|thrilling|beat|clash|showdown|derby|rivals|wins?|won|victory|defeat|draw|triumph|celebration[ -]match|match[ -]at|match[ -]report|\bvs\b/i.test(titleText)) return "\u0646\u0627\u062F\u064A";
  if (MATCH_STORY_MARK.test(titleText) && !CLUB_HISTORY_MARK.test(titleText) && !/years[ -]of/i.test(titleText)) return "\u0642\u0635\u0629";
  if (CLUB_HISTORY_MARK.test(titleText)) return "\u0646\u0627\u062F\u064A";
  if (CLUB_MARK.test(titleText) && !TOURNAMENT_MARK.test(titleText)) return "\u0646\u0627\u062F\u064A";
  if (PLAYER_MARK.test(text)) return "\u0644\u0627\u0639\u0628";
  if (TOURNAMENT_MARK.test(text)) return "\u0628\u0637\u0648\u0644\u0629";
  if (CLUB_MARK.test(text)) return "\u0646\u0627\u062F\u064A";
  return "\u0642\u0635\u0629";
}
function isExceptional(entry) {
  return EXCEPTIONAL_MARK.test(folded(`${entry.url} ${entry.englishTitle} ${entry.title} ${entry.description || ""}`));
}
function scoreOf(entry) {
  const text = folded(`${entry.url} ${entry.englishTitle} ${entry.title} ${entry.keywords}`);
  if (!HISTORY_MARK.test(text) || NOT_RETROSPECTIVE.test(text) || HARD_EXCLUDE.test(text)) return 0;
  if (/president|infantino|partnership|member[ -]associations|unodc/i.test(text) && !/tribute|anniversary|remember|obituary|disaster|tragedy/i.test(text)) return 0;
  if (CURRENT_OR_ADMIN.test(text) && !HISTORY_STRONG.test(text)) return 0;
  let score = 0;
  if (/history|historic/i.test(text)) score += 4;
  if (/legend|classic|greatest|icon|profile/i.test(text)) score += 3;
  if (/remember|anniversary|obituary|tribute|vintage|retro|archive|rewind|throwback|farewell|pioneer|immortal|tragedy|disaster|scandal/i.test(text)) score += 5;
  if (/story|memory|memories|legacy|record|golden[ -]generation|century/i.test(text)) score += 2;
  if (CURRENT_OR_ADMIN.test(text)) score -= 3;
  if (isExceptional(entry)) score += 5;
  return Math.max(0, score);
}
function categoryMatches(entry, category) {
  const type = typeOf(entry);
  if (category.id === "exceptional") return type === "\u0642\u0635\u0629" && isExceptional(entry);
  if (category.id === "strange") return type === "\u0642\u0635\u0629" && !isExceptional(entry);
  if (category.id === "clubs") return type === "\u0646\u0627\u062F\u064A";
  if (category.id === "tournaments") return type === "\u0628\u0637\u0648\u0644\u0629";
  if (category.id === "players") return type === "\u0644\u0627\u0639\u0628";
  if (category.id === "coaches") return type === "\u0645\u062F\u0631\u0628";
  return false;
}
function parseDiscoverySitemap(xml) {
  const entries = [];
  for (const match of String(xml || "").matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)) {
    const block = match[1];
    const url = canonicalUrl(block.match(/<loc\b[^>]*>([\s\S]*?)<\/loc>/i)?.[1] || "");
    if (!url) continue;
    if (/inside\.fifa\.com\/(?:ar|de|es|fr|it|pt|ja|ko|nl|ru|zh|hi|th|sk|tr|vi|id|fa|he)(?:\/|$)/i.test(url)) continue;
    const attrs = [...block.matchAll(/<xhtml:link\b[^>]*>/gi)].map((x) => x[0]);
    const arabic = attrs.find((tag) => /hreflang\s*=\s*["']ar["']/i.test(tag));
    const arabicUrl = arabic ? canonicalUrl(arabic.match(/href\s*=\s*["']([^"']+)["']/i)?.[1] || "") : "";
    const title = cleanTitle(block.match(/<news:title\b[^>]*>([\s\S]*?)<\/news:title>/i)?.[1] || "", url);
    const entry = {
      url,
      title,
      englishTitle: title,
      arabicUrl,
      keywords: decodeXml(block.match(/<news:keywords\b[^>]*>([\s\S]*?)<\/news:keywords>/i)?.[1] || ""),
      description: "",
      lastmod: decodeXml(block.match(/<lastmod\b[^>]*>([\s\S]*?)<\/lastmod>/i)?.[1] || block.match(/<news:publication_date\b[^>]*>([\s\S]*?)<\/news:publication_date>/i)?.[1] || ""),
      publisher: publisherOf(url),
      score: 0,
      tokens: /* @__PURE__ */ new Set()
    };
    entry.score = scoreOf(entry);
    entry.tokens = tokensOf(entry);
    entries.push(entry);
  }
  return entries;
}
function parseCafSearch(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  const entries = [];
  for (const wrapper of data?.items || []) {
    const item = wrapper?.item || wrapper;
    if (!item?.url) continue;
    let url;
    try {
      url = canonicalUrl(new URL(item.url, "https://www.cafonline.com").href);
    } catch {
      continue;
    }
    if (!url) continue;
    const title = cleanTitle(item.title || item.shortTitle || "", url);
    const entry = {
      url,
      title,
      englishTitle: title,
      arabicUrl: "",
      keywords: Array.isArray(item.tags) ? item.tags.join(" ") : "",
      description: decodeXml(String(item.description || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").slice(0, 2500),
      lastmod: String(item.date || ""),
      publisher: "CAF",
      score: 0,
      tokens: /* @__PURE__ */ new Set()
    };
    entry.score = scoreOf(entry);
    entry.tokens = tokensOf(entry);
    entries.push(entry);
  }
  return entries;
}
function sitemapLocations(xml, kind) {
  const rx = kind === "fifa" ? /\/sitemaps\/articles\/\d+$/i : UEFA_SECTIONS;
  return [...String(xml || "").matchAll(/<sitemap\b[^>]*>[\s\S]*?<loc\b[^>]*>([\s\S]*?)<\/loc>[\s\S]*?<\/sitemap>/gi)].map((match) => canonicalUrl(match[1])).filter((url) => url && rx.test(url));
}
async function defaultFetchText(url, options = {}) {
  const response = await fetch(url, {
    headers: { "User-Agent": "KorovaHistoryDiscovery/1.0", Accept: "application/json,application/xml,text/xml,text/html;q=0.9" },
    signal: AbortSignal.timeout(options.timeoutMs || 45e3)
  });
  const text = await response.text();
  if (!response.ok) {
    const error = new Error(`DISCOVERY_HTTP_${response.status}: ${url}`);
    error.status = response.status;
    throw error;
  }
  return text;
}
async function mapLimit(values, limit, worker) {
  const output = new Array(values.length);
  let cursor = 0;
  async function run() {
    while (cursor < values.length) {
      const index = cursor++;
      try {
        output[index] = await worker(values[index]);
      } catch (error) {
        output[index] = { error };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, values.length) }, run));
  return output;
}
async function loadEntries(options) {
  const fetchText = options.fetchText || defaultFetchText;
  const indexes = await mapLimit([FIFA_INDEX, UEFA_INDEX], 2, async (url) => ({ url, text: await fetchText(url) }));
  const maps = [];
  const errors = [];
  for (const result of indexes) {
    if (result?.error) {
      errors.push(String(result.error.message || result.error));
      continue;
    }
    const kind = /fifa\.com/i.test(result.url) ? "fifa" : "uefa";
    const found = sitemapLocations(result.text, kind);
    if (kind === "fifa" && !found.length) maps.push(...[0, 1, 2, 3].map((i) => `https://inside.fifa.com/sitemaps/articles/${i}`));
    else maps.push(...found);
  }
  maps.push("https://www.uefa.com/sitemap.xml");
  const uniqueMaps = [...new Set(maps)];
  if (!uniqueMaps.length) throw new Error(`DISCOVERY_INDEX_UNAVAILABLE: ${errors.join(" | ") || "\u0644\u0627 \u0641\u0647\u0627\u0631\u0633 \u0631\u0633\u0645\u064A\u0629"}`);
  const documents = await mapLimit(uniqueMaps, 4, async (url) => ({ url, text: await fetchText(url) }));
  const entries = [], seen = /* @__PURE__ */ new Set();
  for (const document of documents) {
    if (document?.error) {
      errors.push(String(document.error.message || document.error));
      continue;
    }
    for (const entry of parseDiscoverySitemap(document.text)) {
      if (seen.has(entry.url)) continue;
      seen.add(entry.url);
      entries.push(entry);
    }
  }
  const cafUrl = (probe, pageNumber) => `${CAF_SEARCH}?culture=en-GB&itemsPerPage=60&pageNumber=${pageNumber}&searchTerm=${encodeURIComponent(probe)}&contextIds=-1`;
  const cafUrls = [
    ...CAF_PROBES.flatMap((probe) => [1, 2].map((pageNumber) => cafUrl(probe, pageNumber))),
    ...CAF_ENTITY_PROBES.map((probe) => cafUrl(probe, 1))
  ];
  const cafDocuments = await mapLimit(cafUrls, 4, async (url) => ({ url, text: await fetchText(url) }));
  for (const document of cafDocuments) {
    if (document?.error) {
      errors.push(String(document.error.message || document.error));
      continue;
    }
    for (const entry of parseCafSearch(document.text)) {
      if (seen.has(entry.url)) continue;
      seen.add(entry.url);
      entries.push(entry);
    }
  }
  if (!entries.length) throw new Error(`DISCOVERY_EMPTY: ${errors.join(" | ") || "\u0644\u0627 \u0645\u0648\u0627\u062F \u0631\u0633\u0645\u064A\u0629 \u0642\u0627\u0628\u0644\u0629 \u0644\u0644\u0627\u0643\u062A\u0634\u0627\u0641"}`);
  return { entries, errors };
}
function metadataFromHtml(html) {
  const meta = {};
  for (const match of String(html || "").matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = {};
    for (const attr of match[0].matchAll(/([:\w-]+)\s*=\s*["']([^"']*)["']/g)) attrs[attr[1].toLowerCase()] = decodeXml(attr[2]);
    const key = String(attrs.property || attrs.name || "").toLowerCase();
    if (key === "og:title") meta.title = attrs.content || "";
    if (key === "description" || key === "og:description") meta.description = attrs.content || meta.description || "";
  }
  const decoded = decodeXml(html);
  const tagBlock = decoded.match(/"semanticTags"\s*:\s*\[([^\]]{0,3000})\]/i)?.[1] || "";
  meta.tags = [...tagBlock.matchAll(/"((?:\\.|[^"\\])*)"/g)].map((match) => match[1].replace(/\\"/g, '"')).filter(Boolean).slice(0, 30);
  return meta;
}
async function enrichForCategory(entries, category, options, cache) {
  const fetchText = options.metadataFetchText || options.fetchText || defaultFetchText;
  if (!cache.metadata) cache.metadata = /* @__PURE__ */ new Map();
  const candidates = entries.filter((entry) => {
    if (entry.publisher !== "FIFA" || entry.score < 3 || DATABASE_PAGE.test(new URL(entry.url).pathname)) return false;
    const text = folded(`${entry.url} ${entry.title} ${entry.keywords}`);
    if (HARD_EXCLUDE.test(text) || NOT_RETROSPECTIVE.test(text)) return false;
    if (category.id === "clubs") return CLUB_MARK.test(text);
    if (category.id === "coaches") return COACH_MARK.test(text) || /in[ -]profile|legend|tactician|manager/i.test(text);
    if (category.id === "players") return PLAYER_MARK.test(text) || HISTORY_MARK.test(text) || /farewell|retir|obituary|remember/i.test(text);
    if (category.id === "tournaments") return TOURNAMENT_MARK.test(text) || /history|historic|classic|greatest|record/i.test(text);
    return HISTORY_MARK.test(text);
  }).sort((a, b) => b.score - a.score || (a.lastmod || "").localeCompare(b.lastmod || "") || a.url.localeCompare(b.url)).slice(0, Number(options.metadataLimit || (["players", "tournaments"].includes(category.id) ? 64 : ["clubs", "coaches"].includes(category.id) ? 16 : 12)));
  await mapLimit(candidates, 4, async (entry) => {
    if (cache.metadata.has(entry.url)) return cache.metadata.get(entry.url);
    const promise = (async () => {
      try {
        const result = await fetchText(entry.url);
        const html = typeof result === "string" ? result : String(result?.html || "");
        const metadata = metadataFromHtml(html);
        if (metadata.title) {
          entry.title = cleanTitle(metadata.title, entry.url);
          entry.englishTitle = entry.title;
        }
        if (metadata.description) entry.description = metadata.description.replace(/\s+/g, " ").slice(0, 2500);
        if (metadata.tags?.length) entry.semanticTags = metadata.tags;
        entry.score = scoreOf(entry);
        entry.tokens = tokensOf(entry);
      } catch {
      }
    })();
    cache.metadata.set(entry.url, promise);
    return promise;
  });
}
function anchorList(seed, frequency) {
  const sort = (tokens, respectCap = true) => tokens.filter((token) => {
    const count = frequency.get(token) || 0;
    return count > 0 && (!respectCap || count <= Math.max(80, Math.floor(frequency.total * 0.04)));
  }).sort((a, b) => {
    const yearA = /^\d{4}$/.test(a) ? 1 : 0, yearB = /^\d{4}$/.test(b) ? 1 : 0;
    return frequency.get(a) - frequency.get(b) || yearA - yearB || b.length - a.length || a.localeCompare(b);
  });
  const urlAnchors = sort([...urlTokensOf(seed)], false);
  const urlSet = new Set(urlAnchors);
  const supplemental = isExceptional(seed) ? sort([...seed.tokens].filter((token) => !urlSet.has(token))) : [];
  return [...urlAnchors, ...supplemental].slice(0, 5);
}
function regexFor(anchors) {
  const safe = anchors.slice(0, 5).map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return safe.length ? new RegExp(`(?:${safe.join("|")})`, "i") : void 0;
}
function archivedSupportingPage(entry) {
  const time = Date.parse(entry.lastmod || "");
  return Number.isFinite(time) && Date.now() - time >= 120 * 864e5;
}
function relatedEntries(seed, entries, frequency) {
  const anchors = anchorList(seed, frequency);
  if (!anchors.length) return { anchors, related: [] };
  const primary = anchors[0];
  const related = [];
  const seedType = typeOf(seed);
  for (const entry of entries) {
    if (entry.url === seed.url || DATABASE_PAGE.test(new URL(entry.url).pathname) || NOT_RETROSPECTIVE.test(folded(`${entry.url} ${entry.title}`)) || HARD_EXCLUDE.test(folded(`${entry.url} ${entry.title} ${entry.keywords}`))) continue;
    const matchingTokens = isExceptional(seed) ? entry.tokens : urlTokensOf(entry);
    const shared = anchors.filter((anchor) => matchingTokens.has(anchor));
    const archiveCorroboration = entry.publisher === seed.publisher && archivedSupportingPage(entry) && shared.length >= 2 && (seedType === "\u0645\u062F\u0631\u0628" ? COACH_SUPPORT_MARK.test(folded(`${entry.url} ${entry.title}`)) : entry.score > 0);
    if (entry.score < 3 && !archiveCorroboration) continue;
    const exceptionalPair = isExceptional(seed) && isExceptional(entry) && shared.some((token) => !/^\d{4}$/.test(token) && !["plane", "crash", "crashed", "stadium", "victims", "disaster", "tragedy"].includes(token));
    if (isExceptional(seed) && !isExceptional(entry) && shared.length < 2) continue;
    if (!shared.includes(primary) && !exceptionalPair) continue;
    const required = entry.publisher !== seed.publisher && !exceptionalPair ? 2 : anchors.length > 1 ? 2 : 1;
    if (shared.length < required && !exceptionalPair) continue;
    related.push({ entry, shared: shared.length + (exceptionalPair ? 1 : 0), score: entry.score });
  }
  related.sort((a, b) => b.shared - a.shared || b.score - a.score || a.entry.url.localeCompare(b.entry.url));
  return { anchors, related: [seed, ...related.map((x) => x.entry)].slice(0, 6) };
}
function sourceDefinition(entry, include) {
  return {
    publisher: entry.publisher,
    title: entry.title || slugTitle(entry.url),
    url: entry.url,
    factInclude: include
  };
}
function uniqueName(entry) {
  const arabic = arabicTitle(entry);
  return arabic || entry.title || slugTitle(entry.url);
}
function conciseName(entry) {
  const full = uniqueName(entry);
  const title = String(entry.title || full).replace(/\s+/g, " ").trim();
  const year = title.match(/\b(?:18|19|20)\d{2}\b/)?.[0] || "";
  if (isExceptional(entry) && year) {
    const place = title.match(/\b(zambia|hillsborough|heysel|superga|munich|olembe|olemb[eé]|guinea)\b/i);
    if (place) return `${place[1].charAt(0).toUpperCase() + place[1].slice(1)} ${year}`;
  }
  const colon = title.match(/^([^:]{3,70}):\s*(.+)$/);
  if (colon) {
    const left = colon[1].trim();
    if (!/^(?:caf|fifa|uefa|totalenergies|exclusive[ -]interview|statement|remembering)\b/i.test(left) && left.length <= 48) return left;
    const right = colon[2].split(/\s+[–—]\s+/)[0].trim();
    if (right && right.length <= 48 && !/^(?:the|a|an)\b/i.test(right)) return right;
  }
  const coach = title.match(/\bcoach\s+([A-Z][\wÀ-ÿ'’-]*(?:\s+[A-Z][\wÀ-ÿ'’-]*){0,3})\s*$/);
  if (coach) return coach[1].trim();
  const cleanEntity = (value) => value.trim().replace(/['’]+$/, "").replace(/\s+(?:a|the)\s+legend$/i, "").trim();
  const action = title.match(/^(.+?)\s+(?:writes|makes|says|reveals|reflects|remembers|turns|returns|scores|bids?)\b/i);
  if (action && cleanEntity(action[1]).length > 2 && cleanEntity(action[1]).length <= 48) return cleanEntity(action[1]);
  const club = title.match(/^(.+?)(?:['’](?:s)?)\s+(?:history|legacy|career|anniversary)\b/i);
  if (club && cleanEntity(club[1]).length > 3 && !/^(?:the|a|an)$/i.test(cleanEntity(club[1]))) return cleanEntity(club[1]);
  const remembering = title.match(/^remembering\s+([^:–—]+)/i);
  if (remembering) return cleanEntity(remembering[1]);
  const legendary = title.match(/\blegendary\s+([A-Z][\wÀ-ÿ'’-]+)/);
  if (legendary && !/^(?:coach|player|team|club)$/i.test(legendary[1])) return legendary[1];
  return full;
}
function knownEntityHaystacks(topics) {
  return (topics || []).map((topic) => folded([
    topic?.name,
    ...topic?.aliases || [],
    ...(topic?.officialSources || []).flatMap((source) => [source?.title, source?.url])
  ].filter(Boolean).join(" ")));
}
function hasStandaloneToken(text, token) {
  if (!text || !token) return false;
  const safe = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${safe}(?:[^a-z0-9]|$)`, "i").test(text);
}
async function discoverOfficialTopics({ category, cache = {}, excludeKeys = /* @__PURE__ */ new Set(), excludeNames = /* @__PURE__ */ new Set(), excludeTerms = /* @__PURE__ */ new Set(), knownNames = /* @__PURE__ */ new Set(), knownSources = /* @__PURE__ */ new Set(), knownTopics = [], limit = 16, ...options } = {}) {
  if (!category?.id) throw new Error("DISCOVERY_CATEGORY_REQUIRED");
  if (!cache.entriesPromise) cache.entriesPromise = loadEntries(options);
  const { entries } = await cache.entriesPromise;
  await enrichForCategory(entries, category, options, cache);
  const frequency = /* @__PURE__ */ new Map();
  for (const entry of entries) for (const token of entry.tokens) frequency.set(token, (frequency.get(token) || 0) + 1);
  frequency.total = entries.length;
  const registeredSources = new Set([...knownSources].map((value) => canonicalUrl(value, false)).filter(Boolean));
  const seeds = entries.filter((entry) => {
    const genericPage = /\/history(?:\/(?:clubs?|players?|teams?|video|winners|rankings|h2h|seasons|finals|classics?|legends?))?$/i.test(new URL(entry.url).pathname) || /^(?:history|clubs?|players?|teams?|video|winners|rankings|h2h|seasons|finals|classics?|legends?)$/i.test(entry.title);
    return entry.score >= 3 && !genericPage && !DATABASE_PAGE.test(new URL(entry.url).pathname) && categoryMatches(entry, category) && !registeredSources.has(entry.url) && !excludeKeys.has(entry.url);
  }).sort((a, b) => b.score - a.score || (a.lastmod || "").localeCompare(b.lastmod || "") || a.url.localeCompare(b.url));
  const topics = [], seenNames = /* @__PURE__ */ new Set(), seenFamilies = /* @__PURE__ */ new Set(), seenAnchors = /* @__PURE__ */ new Set();
  const knownEntities = knownEntityHaystacks(knownTopics);
  for (const seed of seeds) {
    if (topics.length >= limit) break;
    const { anchors, related } = relatedEntries(seed, entries, frequency);
    if (related.length < 2 || !anchors.length) continue;
    if (anchors.some((anchor) => !/^\d{4}$/.test(anchor) && excludeTerms.has(anchor)) || knownEntities.some((text) => hasStandaloneToken(text, anchors[0]))) continue;
    const family = anchors.slice(0, 2).join("|");
    const identityAnchors = anchors.filter((anchor) => !/^\d{4}$/.test(anchor));
    if (seenFamilies.has(family) || identityAnchors.some((anchor) => seenAnchors.has(anchor))) continue;
    const officialTitle = uniqueName(seed);
    const name = conciseName(seed);
    const nameKey = entityKey(name);
    if (!nameKey || seenNames.has(nameKey) || excludeNames.has(nameKey) || knownNames.has(nameKey) || knownNames.has(entityKey(officialTitle))) continue;
    const include = regexFor(anchors);
    if (!include) continue;
    const type = typeOf(seed);
    const topic = {
      name,
      type,
      englishName: officialTitle,
      officialTitle,
      discoveryKey: seed.url,
      discovered: true,
      exceptional: isExceptional(seed),
      imageInclude: include,
      officialSources: related.map((entry) => sourceDefinition(entry, include)),
      discoveryAnchors: anchors.slice(0, 5)
    };
    seenFamilies.add(family);
    identityAnchors.forEach((anchor) => seenAnchors.add(anchor));
    seenNames.add(nameKey);
    topics.push(topic);
  }
  return topics;
}
var DISCOVERY_INDEX_URLS = Object.freeze([FIFA_INDEX, UEFA_INDEX]);

// worker/history-daily.mjs
var EXCEPTIONAL = /* @__PURE__ */ new Set(["\u062D\u0631\u0628 \u0643\u0631\u0629 \u0627\u0644\u0642\u062F\u0645", "\u0643\u0627\u0631\u062B\u0629 \u0645\u064A\u0648\u0646\u062E \u0627\u0644\u062C\u0648\u064A\u0629", "\u0643\u0627\u0631\u062B\u0629 \u0647\u064A\u0644\u0632\u0628\u0631\u0629", "\u0643\u0627\u0631\u062B\u0629 \u0645\u0644\u0639\u0628 \u0647\u064A\u0633\u0644", "\u0643\u0627\u0631\u062B\u0629 \u0633\u0648\u0628\u0631\u063A\u0627 \u0627\u0644\u062C\u0648\u064A\u0629"]);
var DAILY_SKIP = /* @__PURE__ */ new Set(["\u064A\u062F \u0645\u0627\u0631\u0627\u062F\u0648\u0646\u0627", "\u0645\u0628\u0627\u0631\u0627\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631 \u0648\u0623\u0644\u0645\u0627\u0646\u064A\u0627 1982", "\u062D\u0631\u0628 \u0643\u0631\u0629 \u0627\u0644\u0642\u062F\u0645"]);
var EXTRA_TOPICS = [
  { name: "\u0643\u0627\u0631\u062B\u0629 \u0647\u064A\u0644\u0632\u0628\u0631\u0629", type: "\u0642\u0635\u0629" },
  { name: "\u0643\u0627\u0631\u062B\u0629 \u0645\u0644\u0639\u0628 \u0647\u064A\u0633\u0644", type: "\u0642\u0635\u0629" },
  { name: "\u0643\u0627\u0631\u062B\u0629 \u0633\u0648\u0628\u0631\u063A\u0627 \u0627\u0644\u062C\u0648\u064A\u0629", type: "\u0642\u0635\u0629" },
  { name: "\u0627\u0644\u0628\u0631\u0627\u0632\u064A\u0644 \u0636\u062F \u0623\u0644\u0645\u0627\u0646\u064A\u0627 (\u0643\u0623\u0633 \u0627\u0644\u0639\u0627\u0644\u0645 2014)", type: "\u0642\u0635\u0629" },
  { name: "\u0645\u0627\u0631\u0627\u0643\u0627\u0646\u0627\u0632\u0648 1950", type: "\u0642\u0635\u0629" },
  { name: "\u0645\u0628\u0627\u0631\u0627\u0629 \u0627\u0644\u0642\u0631\u0646 1970", type: "\u0642\u0635\u0629" },
  { name: "\u0645\u0646\u062A\u062E\u0628 \u0627\u0644\u0628\u0631\u0627\u0632\u064A\u0644 1970", type: "\u0642\u0635\u0629" },
  { name: "\u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0648\u0646 \u0648\u0627\u0644\u0623\u0631\u062C\u0646\u062A\u064A\u0646 1990", type: "\u0642\u0635\u0629" },
  { name: "\u0627\u0644\u0633\u0646\u063A\u0627\u0644 \u0648\u0641\u0631\u0646\u0633\u0627 2002", type: "\u0642\u0635\u0629" },
  { name: "\u0627\u0644\u0645\u063A\u0631\u0628 \u0641\u064A \u0643\u0623\u0633 \u0627\u0644\u0639\u0627\u0644\u0645 2022", type: "\u0642\u0635\u0629" },
  { name: "\u0631\u064A\u0645\u0648\u0646\u062A\u0627\u062F\u0627 \u0628\u0631\u0634\u0644\u0648\u0646\u0629 2017", type: "\u0642\u0635\u0629" },
  { name: "\u0631\u064A\u0645\u0648\u0646\u062A\u0627\u062F\u0627 \u0631\u0648\u0645\u0627 2018", type: "\u0642\u0635\u0629" },
  { name: "\u0631\u064A\u0645\u0648\u0646\u062A\u0627\u062F\u0627 \u0644\u064A\u0641\u0631\u0628\u0648\u0644 2019", type: "\u0642\u0635\u0629" },
  { name: "\u0627\u0644\u062C\u0632\u0627\u0626\u0631 \u0628\u0637\u0644\u0629 \u0623\u0641\u0631\u064A\u0642\u064A\u0627 1990", type: "\u0642\u0635\u0629" },
  { name: "\u0627\u0644\u062C\u0632\u0627\u0626\u0631 \u0628\u0637\u0644\u0629 \u0623\u0641\u0631\u064A\u0642\u064A\u0627 2019", type: "\u0642\u0635\u0629" }
];
var ALL_TOPICS = [...HISTORY_TOPICS, ...EXTRA_TOPICS];
var isExceptionalTopic = (topic) => EXCEPTIONAL.has(topic.name) || topic.exceptional === true;
var DAILY_CATEGORIES = Object.freeze([
  { id: "clubs", label: "\u0623\u0646\u062F\u064A\u0629", match: (t) => t.type === "\u0646\u0627\u062F\u064A" },
  { id: "tournaments", label: "\u0628\u0637\u0648\u0644\u0627\u062A", match: (t) => t.type === "\u0628\u0637\u0648\u0644\u0629" },
  { id: "players", label: "\u0644\u0627\u0639\u0628\u0648\u0646", match: (t) => t.type === "\u0644\u0627\u0639\u0628" },
  { id: "coaches", label: "\u0645\u062F\u0631\u0628\u0648\u0646", match: (t) => t.type === "\u0645\u062F\u0631\u0628" },
  { id: "strange", label: "\u0642\u0635\u0635 \u0643\u0631\u0648\u064A\u0629 \u063A\u0631\u064A\u0628\u0629", match: (t) => t.type === "\u0642\u0635\u0629" && !isExceptionalTopic(t) && !DAILY_SKIP.has(t.name) },
  { id: "exceptional", label: "\u062D\u0631\u0648\u0628 \u0648\u0623\u062D\u062F\u0627\u062B \u0627\u0633\u062A\u062B\u0646\u0627\u0626\u064A\u0629", match: (t) => isExceptionalTopic(t) && !DAILY_SKIP.has(t.name) }
]);
var CLUB_PRIORITY = ["\u0631\u064A\u0627\u0644 \u0645\u062F\u0631\u064A\u062F", "\u0628\u0631\u0634\u0644\u0648\u0646\u0629", "\u0644\u064A\u0641\u0631\u0628\u0648\u0644", "\u0623\u064A\u0627\u0643\u0633 \u0623\u0645\u0633\u062A\u0631\u062F\u0627\u0645", "\u0627\u0644\u0646\u0627\u062F\u064A \u0627\u0644\u0623\u0647\u0644\u064A", "\u0646\u0627\u062F\u064A \u0628\u0648\u0631\u062A\u0648", "\u0646\u0627\u062F\u064A \u0628\u0646\u0641\u064A\u0643\u0627", "\u0645\u0648\u0644\u0648\u062F\u064A\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631", "\u0634\u0628\u064A\u0628\u0629 \u0627\u0644\u0642\u0628\u0627\u0626\u0644", "\u0648\u0641\u0627\u0642 \u0633\u0637\u064A\u0641"];
var OFFICIAL_TOPIC_SOURCES = Object.freeze({
  "\u0627\u0644\u0646\u0627\u062F\u064A \u0627\u0644\u0623\u0647\u0644\u064A": [
    { publisher: "CAF", title: "\u0627\u0644\u0623\u0647\u0644\u064A \u0648\u0645\u0633\u0627\u0631 \u0627\u0644\u0647\u064A\u0645\u0646\u0629 \u0627\u0644\u0625\u0641\u0631\u064A\u0642\u064A\u0629", url: "https://www.cafonline.com/caf-champions-league/news/ahly-looking-at-maintaining-dominance-in-africa/" },
    { publisher: "CAF", title: "\u0645\u0644\u0641 \u0627\u0644\u0623\u0647\u0644\u064A \u0642\u0628\u0644 \u0646\u0647\u0627\u0626\u064A \u062F\u0648\u0631\u064A \u0623\u0628\u0637\u0627\u0644 \u0625\u0641\u0631\u064A\u0642\u064A\u0627", url: "https://www.cafonline.com/caf-champions-league/news/totalenergies-caf-cl-final-meet-the-finalists/", imageExclude: /kaizer|chiefs/i },
    { publisher: "CAF", title: "\u0633\u062C\u0644 \u0627\u0644\u0623\u0647\u0644\u064A \u0641\u064A \u0643\u0623\u0633 \u0627\u0644\u0633\u0648\u0628\u0631 \u0627\u0644\u0625\u0641\u0631\u064A\u0642\u064A", url: "https://www.cafonline.com/caf-super-cup/news/all-you-need-to-know-about-the-totalenergies-caf-super-cup-2024/" }
  ],
  "\u0648\u0641\u0627\u0642 \u0633\u0637\u064A\u0641": [
    { publisher: "CAF", title: "\u0648\u0641\u0627\u0642 \u0633\u0637\u064A\u0641 \u0648\u0627\u0644\u0639\u0648\u062F\u0629 \u0641\u064A \u0646\u0647\u0627\u0626\u064A 1988", url: "https://www.cafonline.com/caf-champions-league/news/a-rare-event-teams-to-have-overturned-a-first-leg-deficit-in-the-totalenergies-caf-champions-league-final/" },
    { publisher: "CAF", title: "A history of country derbies in the CAF Champions League", url: "https://www.cafonline.com/caf-champions-league/news/a-history-of-country-derbies-in-the-totalenergies-caf-champions-league/" },
    { publisher: "CAF", title: "ES Setif vs Al Ahly: Confirmation or Comeback", url: "https://www.cafonline.com/caf-champions-league/news/es-setif-vs-al-ahly-confirmation-or-comeback/" },
    { publisher: "CAF", title: "Debutants Fortune FC shock ES Setif in Bakau", url: "https://www.cafonline.com/caf-champions-league/news/debutants-fortune-fc-shock-es-setif-in-bakau/" }
  ],
  "\u062F\u0648\u0631\u064A \u0623\u0628\u0637\u0627\u0644 \u0623\u0648\u0631\u0648\u0628\u0627": [
    { publisher: "UEFA", title: "Setting the standard for club football", url: "https://www.uefa.com/uefachampionsleague/news/0268-121578ca9f2b-3ebc8c09202b-1000--setting-the-standard-for-club-football/" },
    { publisher: "UEFA", title: "Sixty-five years of European club football", url: "https://www.uefa.com/uefachampionsleague/news/0253-0d806e351eaa-c122dffd9552-1000--sixty-five-years-of-european-club-football/" },
    { publisher: "UEFA", title: "Fifty years of finals", url: "https://www.uefa.com/uefachampionsleague/news/01a9-0e6ccbd2937e-2089cb6fcefc-1000--fifty-years-of-finals/" },
    { publisher: "UEFA", title: "Which teams have won the European Cup or Champions League?", url: "https://www.uefa.com/uefachampionsleague/news/0275-1541637ad1db-88aeeefefefd-1000--which-teams-have-won-the-european-cup-or-champions-league/" }
  ],
  "\u0631\u0627\u0628\u062D \u0645\u0627\u062C\u0631": [
    { publisher: "FIFA", title: "Madjer, une marque d\xE9pos\xE9e", url: "https://inside.fifa.com/fr/news/madjer-une-marque-deposee-881275" },
    { publisher: "UEFA", title: "Legendary Moments: Madjer's back-heel", url: "https://www.uefa.com/uefachampionsleague/news/021f-0e8fdb967775-761b0eca2869-1000--legendary-moments-madjer-s-back-heel/" },
    { publisher: "FC Porto", title: "Vintage: Madjer", url: "https://www.fcporto.pt/pt/noticias/20241203-pt-vintage-madjer" }
  ],
  "\u0623\u0644\u064A\u0643\u0633 \u0641\u064A\u0631\u063A\u0633\u0648\u0646": [
    { publisher: "UEFA", title: "In profile: Sir Alex Ferguson", url: "https://www.uefa.com/uefachampionsleague/news/0253-0d81cb734a50-6f9c9e821390-1000--in-profile-sir-alex-ferguson/" },
    { publisher: "Premier League", title: "Ferguson and Wenger inducted into Premier League Hall of Fame", url: "https://www.premierleague.com/en/news/3123408" },
    { publisher: "FIFA", title: "When the winners cried and the losers danced", url: "https://inside.fifa.com/en/news/united-stun-bayern-in-camp-nou-comeback-2343860" }
  ],
  "\u0645\u0644\u062D\u0645\u0629 \u0625\u0633\u0637\u0646\u0628\u0648\u0644 2005": [
    { publisher: "UEFA", title: "Miracle of Istanbul: the final in the words of Liverpool's heroes", url: "https://www.uefa.com/uefachampionsleague/news/025d-0f782b45c942-3e20b8c30dfa-1000--miracle-of-istanbul-2005-champions-league-final-in-the-w/" },
    { publisher: "FIFA", title: "Football's finest fightbacks", url: "https://inside.fifa.com/news/football-s-finest-fightbacks" },
    { publisher: "Liverpool FC", title: "On this day in 2005: How we reported the miracle of Istanbul", url: "https://www.liverpoolfc.com/news/features/351604-liverpool-2005-champions-league-final-istanbul" },
    { publisher: "Liverpool FC", title: "Istanbul 2005: defining pictures", url: "https://www.liverpoolfc.com/news/first-team/222771-istanbul-2005-11-defining-pictures-on-the-11th-anniversary" },
    { publisher: "UEFA", title: "Ben\xEDtez buoyed by belief", url: "https://www.uefa.com/uefachampionsleague/news/01a9-0e6cccda964d-2b2dc9ccc9ba-1000--benitez-buoyed-by-belief/" },
    { publisher: "UEFA", title: "Xabi Alonso on the 2005 Champions League final", url: "https://fr.uefa.com/uefachampionsleague/news/0270-13e657f3f72b-868b25336332-1000--xabi-alonso-raconte-sa-finale-de-l-uefa-champions-league-2005-a/" }
  ],
  "\u0643\u0627\u0631\u062B\u0629 \u0645\u064A\u0648\u0646\u062E \u0627\u0644\u062C\u0648\u064A\u0629": [
    { publisher: "FIFA", title: "The flowers of Manchester", url: "https://inside.fifa.com/news/the-flowers-manchester-2001912" },
    { publisher: "UEFA", title: "Remembering Harry Gregg, the Hero of Munich", url: "https://www.uefa.com/news-media/news/025a-0f8e7543373b-21fea84ee824-1000--remembering-harry-gregg-the-hero-of-munich/" },
    { publisher: "UEFA", title: "UEFA pays Munich respects", url: "https://www.uefa.com/news-media/news/01ca-0f84cdbcf92c-a2f4a2f8fc99-1000--uefa-pays-munich-respects/" },
    { publisher: "UEFA", title: "Munich survivor Ray Wood dies", url: "https://www.uefa.com/news-media/news/0187-0f843ecde49d-d1af5b34c2af-1000--munich-survivor-ray-wood-dies/" },
    { publisher: "UEFA", title: "United stirred by Milan memories", url: "https://www.uefa.com/uefachampionsleague/news/01a6-0ea791de1dc7-0915d0ba8bc1-1000--united-stirred-by-milan-memories/" },
    { publisher: "UEFA", title: "Keeping pace with the times", url: "https://www.uefa.com/news-media/news/0217-0e9b869ae761-59cebe3d9562-1000--keeping-pace-with-the-times/" }
  ],
  "\u0631\u064A\u0627\u0644 \u0645\u062F\u0631\u064A\u062F": [
    { "publisher": "UEFA", "title": "Real Madrid greatest European games", "url": "https://www.uefa.com/uefachampionsleague/news/newsid=2280456.html" },
    { "publisher": "UEFA", "title": "Madrid's European Cup finals", "url": "https://www.uefa.com/uefachampionsleague/news/0250-0c51077e88f5-16d1b98c88fc-1000--madrid-s-european-cup-finals/" },
    { "publisher": "FIFA", "title": "Real Madrid write new chapter in their rich European history", "url": "https://inside.fifa.com/tournaments/mens/clubworldcup/uae2018/news/real-madrid-write-new-chapter-in-their-rich-european-history" }
  ],
  "\u0628\u0631\u0634\u0644\u0648\u0646\u0629": [
    { "publisher": "FC Barcelona", "title": "125 years since the ad in Los Deportes", "url": "https://www.fcbarcelona.com/en/club/news/4153324/125-years-since-the-ad-in-los-deportes" },
    { "publisher": "FC Barcelona", "title": "114 years of history", "url": "https://www.fcbarcelona.com/en/news/1132934/114-years-of-history" },
    { "publisher": "UEFA", "title": "Club facts: Barcelona", "url": "https://www.uefa.com/uefachampionsleague/news/0252-0e751c35b866-a5ff52197a9f-1000--club-facts-barcelona/" }
  ],
  "\u0644\u064A\u0641\u0631\u0628\u0648\u0644": [
    { "publisher": "Liverpool FC", "title": "Liverpool FC celebrates 133rd birthday", "url": "https://www.liverpoolfc.com/news/liverpool-fc-celebrates-133rd-birthday" },
    { "publisher": "Liverpool FC", "title": "Liverpool Football Club is formed", "url": "https://soccerschools.liverpoolfc.com/history/timeline/1892-1917/liverpool-football-club-is-formed" },
    { "publisher": "UEFA", "title": "Club facts: Liverpool", "url": "https://www.uefa.com/uefaeuropaleague/news/0223-0e91296db014-fdaac582dc61-1000--club-facts-liverpool/" }
  ],
  "\u0623\u064A\u0627\u0643\u0633 \u0623\u0645\u0633\u062A\u0631\u062F\u0627\u0645": [
    { "publisher": "Ajax", "title": "Club history", "url": "https://english.ajax.nl/club/history" },
    { "publisher": "Ajax", "title": "125 years of Ajax: white-red-white history", "url": "https://english.ajax.nl/articles/125-years-of-ajax-white-red-white-history-from-start-to-finish" },
    { "publisher": "UEFA", "title": "Ten claims to fame: Ajax", "url": "https://www.uefa.com/uefaeuropaleague/news/newsid=2462402.html" }
  ],
  "\u0645\u0648\u0644\u0648\u062F\u064A\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631": [
    { "publisher": "FAF", "title": "\u0642\u0631\u0646 \u0639\u0644\u0649 \u062A\u0623\u0633\u064A\u0633 \u0645\u0648\u0644\u0648\u062F\u064A\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631", "url": "https://www.faf.dz/29746/?lang=ar" },
    { "publisher": "CAF", "title": "MC Alger, l'\xE9toffe d\u2019un champion", "url": "https://www.cafonline.com/fr/infos/mc-alger-letoffe-d-un-champion/" },
    { "publisher": "CAF", "title": "1976 \u2013 MC Alger: a rare final comeback", "url": "https://www.cafonline.com/caf-champions-league/news/a-rare-event-teams-to-have-overturned-a-first-leg-deficit-in-the-totalenergies-caf-champions-league-final/" },
    { "publisher": "CAF", "title": "MC Alger hold firm to book Champions League group berth", "url": "https://www.cafonline.com/caf-champions-league/news/mc-alger-hold-firm-to-book-totalenergies-caf-champions-league-group-berth/" }
  ],
  "\u0634\u0628\u064A\u0628\u0629 \u0627\u0644\u0642\u0628\u0627\u0626\u0644": [
    { "publisher": "CAF", "title": "The 16 teams in the CAF Champions League group stage draw", "url": "https://www.cafonline.com/caf-champions-league/news/the-16-teams-in-the-totalenergies-caf-champions-league-group-stage-draw/" },
    { "publisher": "CAF", "title": "Substitute Mouaki sends JS Kabylie into CAF CL quarters", "url": "https://www.cafonline.com/caf-champions-league/news/substitute-mouaki-sends-js-kabylie-into-totalenergies-caf-cl-quarters/" },
    { "publisher": "CAF", "title": "Souyad late winner sees Kabylie stun holders Wydad", "url": "https://www.cafonline.com/total-caf-champions-league/2022/news/souyad-late-winner-sees-kabylie-stun-holders-wydad" },
    { "publisher": "CAF", "title": "All you need to know about past winners of the CAF Champions League", "url": "https://www.cafonline.com/caf-champions-league/news/all-you-need-to-know-about-past-winners-of-the-caf-champions-league/" }
  ],
  "\u0646\u0627\u062F\u064A \u0628\u0648\u0631\u062A\u0648": [
    { "publisher": "FC Porto", "title": "Uma paix\xE3o com 132 anos", "url": "https://www.fcporto.pt/pt/noticias/20250928-pt-uma-paixao-com-132-anos" },
    { "publisher": "UEFA", "title": "Raise a glass to Porto", "url": "https://www.uefa.com/uefachampionsleague/news/025a-0eaae2d4aef0-8d3790dac4c0-1000--raise-a-glass-to-porto/" },
    { "publisher": "UEFA", "title": "Club facts: Porto", "url": "https://www.uefa.com/uefaeuropaleague/news/0253-0e99c819daf8-45480e51051e-1000--club-facts-porto/" },
    { "publisher": "FC Porto", "title": "Duas d\xE9cadas de Gelsenkirchen", "url": "https://www.fcporto.pt/pt/noticias/20240526-pt-duas-decadas-de-gelsenkirchen" }
  ],
  "\u0646\u0627\u062F\u064A \u0628\u0646\u0641\u064A\u0643\u0627": [
    { "publisher": "SL Benfica", "title": "Funda\xE7\xE3o", "url": "https://www.slbenfica.pt/en-us/instituicao/clube/historia/fundacao", "imageExclude": /./ },
    { "publisher": "UEFA", "title": "Benfica's century of success", "url": "https://www.uefa.com/news-media/news/019a-0e6acd549833-74fb4b70b4ee-1000--benfica-s-century-of-success/" },
    { "publisher": "UEFA", "title": "1961/62: Eus\xE9bio strikes gold for Benfica", "url": "https://www.uefa.com/uefachampionsleague/news/0258-0e6a045944ea-75ee25be6a88-1000--1961-62-eusebio-strikes-gold-for-benfica/" },
    { "publisher": "UEFA", "title": "The greatest teams of all time: Benfica 1960-62", "url": "https://www.uefa.com/uefachampionsleague/news/0253-0d7ff54758e9-79e665db9ac4-1000--the-greatest-teams-of-all-time-benfica-1960-62/" },
    { "publisher": "SL Benfica", "title": "Two-time European Champion in Amsterdam", "url": "https://www.slbenfica.pt/en-us/agora/noticias/2017_2018/05/02/efemeride-benfica-bicampeao-europeu-1962", "imageOnly": /bicampeao|eusebio|1961|1962/i },
    { "publisher": "UEFA", "title": "Eus\xE9bio's 75th birthday: Watch his finest hour", "url": "https://www.uefa.com/uefachampionsleague/news/0235-0e9613933666-0ee051766d5e-1000--eusebio-s-75th-birthday-watch-his-finest-hour/" }
  ],
  "\u0643\u0623\u0633 \u0627\u0644\u0639\u0627\u0644\u0645 \u0644\u0643\u0631\u0629 \u0627\u0644\u0642\u062F\u0645": [
    { "publisher": "FIFA", "title": "Classic World Cup curtain-raisers remembered", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/classic-curtain-raisers-remembered-as-qatar-2022-countdown-continues" },
    { "publisher": "FIFA", "title": "The Finals that made history", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/the-finals-that-made-history" },
    { "publisher": "FIFA", "title": "FIFA Legends mark the 1,000th match of the World Cup", "url": "https://inside.fifa.com/organisation/news/fifa-legends-mark-match-1000-world-cup" }
  ],
  "\u0643\u0623\u0633 \u0623\u0645\u0645 \u0623\u0641\u0631\u064A\u0642\u064A\u0627": [
    { "publisher": "CAF", "title": "Before Morocco 2025: The champions who built AFCON's legacy", "url": "https://www.cafonline.com/afcon2025/news/before-morocco-2025-the-champions-who-built-afcon-s-legacy/" },
    { "publisher": "CAF", "title": "The evolution of the AFCON trophy: A definitive history", "url": "https://www.cafonline.com/afcon2025/news/the-evolution-of-the-totalenergies-caf-afcon-trophy-a-definitive-history/" },
    { "publisher": "CAF", "title": "Africa Cup of Nations informative facts", "url": "https://www.cafonline.com/caf-africa-cup-of-nations/news/totalenergies-caf-africa-cup-of-nations-informative-facts/" }
  ],
  "\u0643\u0648\u0628\u0627 \u0623\u0645\u0631\u064A\u0643\u0627": [
    { "publisher": "CONMEBOL Copa Am\xE9rica", "title": "110 Years of the Copa Am\xE9rica", "url": "https://copaamerica.com/en/news/110-years-conmebol-copa-america", "excludeFacts": true },
    { "publisher": "CONMEBOL Copa Am\xE9rica", "title": "Every Copa Am\xE9rica Champion in History", "url": "https://copaamerica.com/en/news/all-of-the-conmebol-copa-america-champions" },
    { "publisher": "CONMEBOL Copa Am\xE9rica", "title": "All Copa Am\xE9rica editions: champions, hosts and iconic players", "url": "https://copaamerica.com/en/news/all-conmebol-copa-america-editions-champions-host-nations-best-players" },
    { "publisher": "CONMEBOL Copa Am\xE9rica", "title": "The Copa Am\xE9rica Trophy: History and design", "url": "https://copaamerica.com/en/news/conmebol-copa-america-trophy-history-weight-who-designed-it" }
  ],
  "\u062F\u0648\u0631\u064A \u0623\u0628\u0637\u0627\u0644 \u0623\u0641\u0631\u064A\u0642\u064A\u0627": [
    { "publisher": "CAF", "title": "All you need to know about past winners of the CAF Champions League", "url": "https://www.cafonline.com/caf-champions-league/news/all-you-need-to-know-about-past-winners-of-the-caf-champions-league/" },
    { "publisher": "CAF", "title": "North vs South: how North Africa has dominated this competition", "url": "https://www.cafonline.com/caf-champions-league/news/north-vs-south-how-north-africa-has-dominated-this-competition/" },
    { "publisher": "CAF", "title": "CAF Competitions", "url": "https://www.cafonline.com/en/competitions/caf-competitions/" }
  ],
  "\u0643\u0623\u0633 \u0627\u0644\u0639\u0627\u0644\u0645 \u0644\u0644\u0623\u0646\u062F\u064A\u0629": [
    { "publisher": "FIFA", "title": "A world first for the new millennium", "url": "https://inside.fifa.com/news/a-world-first-for-the-new-millennium" },
    { "publisher": "FIFA", "title": "The FIFA Club World Cup in numbers", "url": "https://inside.fifa.com/tournaments/mens/clubworldcup/uae2021/news/the-fifa-club-world-cup-in-stats" },
    { "publisher": "FIFA", "title": "FIFA Club World Cup Morocco 2022 in Numbers", "url": "https://inside.fifa.com/news/fifa-club-world-cup-morocco-2022-tm-in-numbers" },
    { "publisher": "FIFA", "title": "Real Madrid write new chapter in their rich European history", "url": "https://inside.fifa.com/tournaments/mens/clubworldcup/uae2018/news/real-madrid-write-new-chapter-in-their-rich-european-history" }
  ],
  "\u0627\u0644\u062F\u0648\u0631\u064A \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A \u0627\u0644\u0645\u0645\u062A\u0627\u0632": [
    { "publisher": "Premier League", "title": "Premier League History, Origins & Creation", "url": "https://www.premierleague.com/en/history" },
    { "publisher": "Premier League", "title": "1992/93 Season Review", "url": "https://www.premierleague.com/en/news/58731" },
    { "publisher": "Premier League", "title": "New to the Premier League? Here's all you need to know", "url": "https://www.premierleague.com/en/news/4365156/premier-leagues-beginners-guide-all-you-need-to-know" }
  ],
  "\u0627\u0644\u062F\u0648\u0631\u064A \u0627\u0644\u0625\u0633\u0628\u0627\u0646\u064A": [
    { "publisher": "LaLiga", "title": "LaLiga remembers 90 years of professional football history", "url": "https://www.laliga.com/en-GB/news/laliga-remembers-90-years-of-professional-football-history" },
    { "publisher": "LaLiga", "title": "LaLiga premieres 90 years of stories that made history", "url": "https://www.laliga.com/en-GB/news/laliga-premieres-the-series-90-years-of-stories-that-made-history" },
    { "publisher": "RFEF", "title": "Historia de la Liga espa\xF1ola: Los primeros a\xF1os", "url": "https://rfef.es/es/noticias/historia-de-la-liga-espanola-los-primeros-anos-1929-1936" }
  ],
  "\u0644\u062E\u0636\u0631 \u0628\u0644\u0648\u0645\u064A": [
    { "publisher": "FIFA", "title": "Belloumi: Algeria have a great footballing history", "url": "https://inside.fifa.com/news/belloumi-algeria-have-a-great-footballing-history-2847178" },
    { "publisher": "FIFA", "title": "Salah Assad, m\xE9moire du miracle alg\xE9rien", "url": "https://inside.fifa.com/fr/tournaments/mens/worldcup/1982spain/news/salah-assad-memoire-du-miracle-algerien-2791350" },
    { "publisher": "FIFA", "title": "Star-studded memories of the first Futsal World Cup", "url": "https://inside.fifa.com/news/star-studded-memories-of-the-first-futsal-world-cup-2830895" },
    { "publisher": "CAF", "title": "La cr\xE8me des footballeurs issus des villes h\xF4tes du CHAN 2022", "url": "https://www.cafonline.com/fr/championnat-dafrique-des-nations/news/la-creme-des-footballeurs-issus-des-villes-hotes-du-chan-totalenergies-2022/" },
    { "publisher": "FIFA", "title": "African nations at the FIFA World Cup", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/african-nations-at-the-fifa-world-cup" },
    { "publisher": "CAF", "title": "CAN 1988: Le Maroc, th\xE9\xE2tre d'une comp\xE9tition historique", "url": "https://www.cafonline.com/fr/can2025/infos/can-1988-le-maroc-theatre-dune-competition-historique/", "imageInclude": /gettyimages-98138871/i, "excludeFacts": true }
  ],
  "\u0632\u064A\u0646 \u0627\u0644\u062F\u064A\u0646 \u0632\u064A\u062F\u0627\u0646": [
    { "publisher": "FIFA", "title": "Zidane, \xE9toile d'or dans le ciel Bleu", "url": "https://inside.fifa.com/fr/news/zidane-etoile-d-or-dans-le-ciel-bleu" },
    { "publisher": "FIFA", "title": "Zidane heads France to the heavens", "url": "https://inside.fifa.com/news/zidane-heads-france-the-heavens-2134354" },
    { "publisher": "FIFA", "title": "15 mai 2002 : Le coup de g\xE9nie de Zizou", "url": "https://inside.fifa.com/fr/news/15-mai-2002-le-coup-de-genie-de-zizou" }
  ],
  "\u062F\u064A\u064A\u063A\u0648 \u0645\u0627\u0631\u0627\u062F\u0648\u0646\u0627": [
    { "publisher": "FIFA", "title": "Diego Maradona: images of a unique career", "url": "https://inside.fifa.com/news/diego-maradona-images-of-a-unique-career" },
    { "publisher": "FIFA", "title": "Happy 60th, Diego", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1982spain/news/happy-60th-maradona" },
    { "publisher": "FIFA", "title": "Maradona at the World Cup", "url": "https://inside.fifa.com/en/news/happy-birthday-to-you-2847179-x8868" },
    { "publisher": "FIFA", "title": "Maradona's immortal 11-second dash", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1986mexico/news/maradona-s-immortal-11-second-dash-2802747" }
  ],
  "\u0628\u064A\u0644\u064A\u0647": [
    { "publisher": "FIFA", "title": "FIFA President pays tribute to Pel\xE9 one year on", "url": "https://inside.fifa.com/organisation/president/news/fifa-president-pays-tribute-to-pele-one-year-on-from-his-passing" },
    { "publisher": "FIFA", "title": "Regal images of football's king", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1970mexico/news/regal-images-of-football-s-king-pele" },
    { "publisher": "FIFA", "title": "Ronaldo presents Pel\xE9's wife with The Best FIFA Special Award", "url": "https://inside.fifa.com/organisation/news/ronaldo-presents-peles-wife-marcia-aoki-with-special-recognition-award" },
    { "publisher": "FIFA", "title": "Football and the world mourns Pel\xE9", "url": "https://inside.fifa.com/news/pele-immortal-forever-with-us" }
  ],
  "\u064A\u0648\u0647\u0627\u0646 \u0643\u0631\u0648\u064A\u0641": [
    { "publisher": "FIFA", "title": "Farewell to football's thriller incomparable", "url": "https://inside.fifa.com/en/news/farewell-to-football-s-thriller-incomparable-2772199" },
    { "publisher": "UEFA", "title": "Johan Cruyff, le joueur du peuple", "url": "https://fr.uefa.com/news-media/news/0253-0d811291ae5d-2302c974f153-1000--johan-cruyff-le-joueur-du-peuple/" },
    { "publisher": "FIFA", "title": "Cruyff, le plus grand maestro n\xE9erlandais", "url": "https://inside.fifa.com/fr/news/cruyff-le-plus-grand-maestro-neerlandais" },
    { "publisher": "Ajax", "title": "Fourteen photos: The story of Cruijff at Ajax", "url": "https://english.ajax.nl/articles/fourteen-photos-the-story-of-cruijff-at-ajax" },
    { "publisher": "FC Barcelona", "title": "Johan Cruyff", "url": "https://www.fcbarcelona.com/en/card/648131/johan-cruyff" }
  ],
  "\u0641\u0631\u0627\u0646\u0632 \u0628\u0643\u0646\u0628\u0627\u0648\u0631": [
    { "publisher": "FIFA", "title": "A tribute to Franz Beckenbauer: 1945-2024", "url": "https://inside.fifa.com/organisation/news/a-tribute-to-franz-beckenbauer-1945-2024" },
    { "publisher": "FIFA", "title": "Der Kaiser turns 75", "url": "https://inside.fifa.com/en/news/der-kaiser-turns-75" },
    { "publisher": "UEFA", "title": "EURO 1972 Team of the Tournament", "url": "https://www.uefa.com/uefaeuro/history/news/0253-0d7bd0da58f2-d557c23f55fa-1000--euro-1972-team-of-the-tournament/" }
  ],
  "\u062C\u0648\u0631\u062C \u0648\u064A\u0627": [
    { "publisher": "AC Milan", "title": "George Weah: stats and matches", "url": "https://www.acmilan.com/en/club/legends/players/weah" },
    { "publisher": "CAF", "title": "Rich history of the CAF Men's Player of the Year Award", "url": "https://www.cafonline.com/news/rich-history-of-the-caf-men-s-player-of-the-year-award/" },
    { "publisher": "CAF", "title": "CAF President concludes successful visit to Liberia and Sierra Leone", "url": "https://www.cafonline.com/news/caf-president-concludes-successful-visit-to-liberia-and-sierra-leone" },
    { "publisher": "AC Milan", "title": "Time machine: Weah in AC Milan v Sparta Praha", "url": "https://www.acmilan.com/en/news/articles/history/2024-03-05/time-machine-weah-in-ac-milan-v-sparta-praha" }
  ],
  "\u0635\u0627\u0645\u0648\u064A\u0644 \u0625\u064A\u062A\u0648": [
    { "publisher": "CAF", "title": "Celebrating the legends of the Africa Cup of Nations", "url": "https://www.cafonline.com/caf-africa-cup-of-nations/news/one-year-to-go-before-totalenergies-caf-afcon-2025-celebrating-the-legends-of-the-competition/" },
    { "publisher": "FIFA", "title": "Samuel Eto'o career and honours", "url": "https://inside.fifa.com/en/news/happy-birthday-to-you-2768811" },
    { "publisher": "FIFA", "title": "Eto'o, la preuve par neuf", "url": "https://inside.fifa.com/fr/news/eto-o-la-preuve-par-neuf-2428503" },
    { "publisher": "CAF", "title": "AFCON Records \u2013 No one scores like Eto\u2019o", "url": "https://www.cafonline.com/afcon2025/news/afcon-records-no-one-scores-like-eto-o/" }
  ],
  "\u062F\u064A\u062F\u064A\u064A\u0647 \u062F\u0631\u0648\u063A\u0628\u0627": [
    { "publisher": "CAF", "title": "CAF welcomes African football legends to General Assembly", "url": "https://www.cafonline.com/news/caf-welcomes-african-football-legends-to-47th-caf-general-assembly-in-kinshasa/" },
    { "publisher": "FIFA", "title": "Drogba: This competition will be very important for African teams", "url": "https://inside.fifa.com/organisation/news/drogba-this-competition-will-be-very-important-for-african-teams" },
    { "publisher": "FIFA", "title": "Drogba, les m\xE9moires d'un El\xE9phant", "url": "https://inside.fifa.com/fr/news/drogba-les-memoires-d-un-elephant-2418312" },
    { "publisher": "Chelsea FC", "title": "Chelsea's team of 120 centre-forward: Didier Drogba", "url": "https://www.chelseafc.com/en/news/article/chelseas-team-of-120-centre-forward-didier-drogba" }
  ],
  "\u0623\u0631\u0633\u064A\u0646 \u0641\u064A\u0646\u063A\u0631": [
    { "publisher": "UEFA", "title": "Ars\xE8ne Wenger", "url": "https://www.uefa.com/uefachampionsleague/news/0230-0e751b67d864-929d9f122ee0-1000--arsene-wenger/" },
    { "publisher": "Premier League", "title": "Wenger: I pursued perfection at Arsenal", "url": "https://www.premierleague.com/en/news/3123290" },
    { "publisher": "Arsenal", "title": "Ars\xE8ne Wenger statue unveiled at Emirates Stadium", "url": "https://www.arsenal.com/news/arsene-wenger-statue-unveiled-at-emirates-stadium-aJVyt1p24w10" }
  ],
  "\u0643\u0627\u0631\u0644\u0648 \u0623\u0646\u0634\u064A\u0644\u0648\u062A\u064A": [
    { "publisher": "UEFA", "title": "Carlo Ancelotti", "url": "https://www.uefa.com/uefachampionsleague/news/01da-0e822d1f0361-11c7de148b79-1000--carlo-ancelotti/" },
    { "publisher": "FIFA", "title": "The Best FIFA Men's Coach 2024 Carlo Ancelotti", "url": "https://inside.fifa.com/organisation/news/best-awards-ancelotti-hayes-reactions-real-madrid-chelsea-uswnt" },
    { "publisher": "UEFA", "title": "Champions League coaches records", "url": "https://www.uefa.com/uefachampionsleague/news/0281-180976ac459d-c0132ab89877-1000--uefa-champions-league-entraineurs-les-stats/" },
    { "publisher": "Real Madrid", "title": "Ancelotti becomes the most decorated coach in Real Madrid history", "url": "https://www.realmadrid.com/en-US/news/football/first-team/latest-news/ancelotti-18-12-2024" },
    { "publisher": "AC Milan", "title": "Carlo Ancelotti: stats and matches", "url": "https://www.acmilan.com/en/club/legends/players/ancelotti" }
  ],
  "\u0628\u064A\u0628 \u063A\u0648\u0627\u0631\u062F\u064A\u0648\u0644\u0627": [
    { "publisher": "UEFA", "title": "Josep Guardiola", "url": "https://www.uefa.com/uefachampionsleague/news/0252-0e764be2c247-18b687939779-1000--josep-guardiola/" },
    { "publisher": "Premier League", "title": "Pep Guardiola Manager Profile", "url": "https://www.premierleague.com/managers/5285/Josep-Guardiola/overview" },
    { "publisher": "Premier League", "title": "Guardiola's new contract: Stats behind his time at Man City", "url": "https://www.premierleague.com/en/news/4171737" }
  ],
  "\u062C\u0648\u0632\u064A\u0647 \u0645\u0648\u0631\u064A\u0646\u064A\u0648": [
    { "publisher": "UEFA", "title": "Jos\xE9 Mourinho", "url": "https://www.uefa.com/uefachampionsleague/news/0252-0e74e2815f6a-5e149f65904e-1000--jose-mourinho/" },
    { "publisher": "Premier League", "title": "Jos\xE9 Mourinho Manager Profile", "url": "https://www.premierleague.com/managers/2663/Jos%C3%A9-Mourinho/overview" },
    { "publisher": "Premier League", "title": "Mourinho's Premier League history in numbers", "url": "https://www.premierleague.com/en/news/1497703" },
    { "publisher": "FIFA", "title": "11 questions for Jose Mourinho", "url": "https://inside.fifa.com/news/11-questions-for-jose-mourinho-2862355-x5485" },
    { "publisher": "AS Roma", "title": "Timeline: Jose Mourinho's incredible career", "url": "https://www.asroma.com/en/news/61361/timeline-jose-mourinhos-incredible-career-so-far" }
  ],
  "\u062C\u0645\u0627\u0644 \u0628\u0644\u0645\u0627\u0636\u064A": [
    { "publisher": "CAF", "title": "A year ago, Algeria ruled the continent", "url": "https://www.cafonline.com/caf-africa-cup-of-nations/news/a-year-ago-algeria-ruled-the-continent" },
    { "publisher": "CAF", "title": "TotalEnergies CAF AFCON: Meet the Coaches - Group D", "url": "https://www.cafonline.com/caf-africa-cup-of-nations/news/totalenergies-caf-afcon-meet-the-coaches-group-d/" },
    { "publisher": "FIFA", "title": "Algeria reflects on a golden year", "url": "https://inside.fifa.com/news/algeria-reflects-on-a-golden-year" }
  ],
  "\u0641\u0636\u064A\u062D\u0629 \u062E\u064A\u062E\u0648\u0646": [
    { "publisher": "DFB", "title": "\u0623\u0644\u0645\u0627\u0646\u064A\u0627 \u0641\u064A \u0645\u0648\u0646\u062F\u064A\u0627\u0644 1982 \u0648\u062A\u0628\u0639\u0627\u062A \u062E\u064A\u062E\u0648\u0646", "url": "https://www.dfb.de/news/wm-1982erst-im-finale-gegen-italien-chancenlos", "factInclude": /gijon|ballgeschiebe|algerien|österreich|fifa-rüge|hrubesch|weiterkommen/i, "imageExclude": /./ },
    { "publisher": "DFB", "title": "\u062E\u064A\u062E\u0648\u0646 \u0648\u0625\u0642\u0635\u0627\u0621 \u0627\u0644\u062C\u0632\u0627\u0626\u0631 \u0641\u064A \u0633\u062C\u0644 \u0627\u0644\u0645\u0646\u062A\u062E\u0628 \u0627\u0644\u0623\u0644\u0645\u0627\u0646\u064A", "url": "https://www.dfb.de/news/detail/1000-laenderspiele-die-dunklen-stunden-252223", "factInclude": /gijon|Vier Jahre später kam, wieder gegen Österreich/i, "imageExclude": /./ },
    { "publisher": "FIFA", "title": "African nations at the FIFA World Cup", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/african-nations-at-the-fifa-world-cup", "factInclude": /algeria|gijon|belloumi|madjer|west germany player/i, "imageOnly": /algeria|belloumi|madjer|gijon/i },
    { "publisher": "FIFA", "title": "Belloumi: Algeria have a great footballing history", "url": "https://inside.fifa.com/news/belloumi-algeria-have-a-great-footballing-history-2847178" },
    { "publisher": "FIFA", "title": "82 days to go: The party gets bigger in Spain", "url": "https://inside.fifa.com/tournaments/mens/worldcup/2018russia/news/march-24--wc-countdown-82-days-2934012", "factInclude": /1982|24 participants|24 sides|second round|twelve teams|Algeria|Honduras|Cameroon|Kuwait|New Zealand/i },
    { "publisher": "CAF", "title": "La cr\xE8me des footballeurs issus des villes h\xF4tes du CHAN 2022", "url": "https://www.cafonline.com/fr/championnat-dafrique-des-nations/news/la-creme-des-footballeurs-issus-des-villes-hotes-du-chan-totalenergies-2022/", "excludeFacts": true },
    { "publisher": "CAF", "title": "CHAN is an important platform to discover new African stars \u2013 Rabah Madjer", "url": "https://www.cafonline.com/caf-african-nations-championship/news/chan-is-an-important-platform-to-discover-new-african-stars-rabah-madjer/", "excludeFacts": true }
  ],
  "\u0645\u0639\u062C\u0632\u0629 \u0644\u064A\u0633\u062A\u0631 \u0633\u064A\u062A\u064A 2016": [
    { "publisher": "Premier League", "title": "2015/16 Season Review", "url": "https://www.premierleague.com/en/news/693680" },
    { "publisher": "Premier League", "title": "The Premier League's greatest underdog stories", "url": "https://www.premierleague.com/en/news/4220354" },
    { "publisher": "Premier League", "title": "2016/17 preview: Foxes look to upset odds again", "url": "https://www.premierleague.com/en/news/67802" }
  ],
  "\u0645\u0639\u062C\u0632\u0629 \u0628\u064A\u0631\u0646 1954": [
    { "publisher": "FIFA", "title": "4 juillet 1954 : le miracle de Berne", "url": "https://inside.fifa.com/fr/news/miracle-berne-1194303" },
    { "publisher": "FIFA", "title": "Bern braces itself for Switzerland 1954", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1954switzerland/news/bern-braces-itself-for-switzerland-1954-2846410" },
    { "publisher": "FIFA", "title": "West Germany great Horst Eckel passes away", "url": "https://inside.fifa.com/en/news/west-germany-great-horst-eckel-passes-away" }
  ],
  "\u0632\u0627\u0626\u064A\u0631 \u0648\u0631\u0643\u0644\u0629 1974": [
    { "publisher": "FIFA", "title": "22 juin 1974 : Le Za\xEFre entre dans l'histoire", "url": "https://inside.fifa.com/fr/tournaments/mens/worldcup/2014brazil/news/le-zaire-entre-dans-l-histoire-et-en-sort-sans-gloire-2380908" },
    { "publisher": "FIFA", "title": "Leopards roar to Germany 1974", "url": "https://inside.fifa.com/news/leopards-roar-germany-1974-771439" },
    { "publisher": "FIFA", "title": "Cuper hoping to make the Leopards roar", "url": "https://inside.fifa.com/en/news/cuper-hoping-to-make-the-leopards-roar" }
  ],
  "\u0623\u0633\u062A\u0631\u0627\u0644\u064A\u0627 \u0648\u0633\u0627\u0645\u0648\u0627 \u0627\u0644\u0623\u0645\u0631\u064A\u0643\u064A\u0629 31-0": [
    { "publisher": "FIFA", "title": "The story behind an unlikely world record", "url": "https://inside.fifa.com/news/the-story-behind-an-unlikely-world-record", "imageExclude": /next-goal-wins|film-poster|pxoj0dzyeufx0zngggy7/i },
    { "publisher": "FIFA", "title": "Tears and cheers as goal king Archie bids farewell", "url": "https://inside.fifa.com/news/tears-and-cheers-as-goal-king-archie-bids-farewell-2791455" },
    { "publisher": "FIFA", "title": "Football Federation American Samoa", "url": "https://inside.fifa.com/associations/ASA" }
  ],
  "\u063A\u0627\u0646\u0627 \u0648\u0627\u0644\u0623\u0648\u0631\u0648\u063A\u0648\u0627\u064A 2010": [
    { "publisher": "FIFA", "title": "De revancha en revancha: las historias detr\xE1s del Grupo H", "url": "https://inside.fifa.com/es/tournaments/mens/worldcup/qatar2022/news/de-revancha-en-revancha-las-historias-detras-del-grupo-h", "imageOnly": /jczpxe2dqcdlut0q9rxc|ghana|gyan/i },
    { "publisher": "FIFA", "title": "63 days to go: Extra-time drama", "url": "https://inside.fifa.com/tournaments/mens/worldcup/2018russia/news/1204--63-days-to-go-2937236", "imageOnly": /11ee45de7df4698d/i },
    { "publisher": "FIFA", "title": "RE-LIVE: 2010 World Cup Rewind", "url": "https://inside.fifa.com/tournaments/mens/worldcup/2018russia/news/watch-2010-world-cup-rewind" },
    { "publisher": "FIFA", "title": "Reunions aplenty in Group H", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/article-page-greater-than-fwc-draw-2022-greater-than-group-h-rematch-group", "imageOnly": /jczpxe2dqcdlut0q9rxc|ghana|gyan/i },
    { "publisher": "FIFA", "title": "African nations at the FIFA World Cup", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/african-nations-at-the-fifa-world-cup", "imageOnly": /ghana|boateng|gyan/i }
  ],
  "\u0642\u0636\u064A\u0629 \u0643\u0627\u0644\u062A\u0634\u064A\u0648\u0628\u0648\u0644\u064A": [
    { "publisher": "UEFA", "title": "Juve and two others relegated", "url": "https://www.uefa.com/news-media/news/01b7-0f848bc6c2b9-9a50289a4924-1000--juve-and-two-others-relegated/" },
    { "publisher": "FIGC", "title": "Assegnazione scudetto 2006 all\u2019Inter", "url": "https://www.figc.it/it/federazione/news/tfn-assegnazione-scudetto-2006-all-inter-dichiarato-inammissibile-il-ricorso-della-juventus/" },
    { "publisher": "Juventus", "title": "Rinascita", "url": "https://www.juventus.com/it/club/la-storia/la-rinascita" },
    { "publisher": "Inter", "title": "Serie A 2005/06: il titolo assegnato dopo Calciopoli", "url": "https://www.inter.it/en/club/palmares/serie-a?season=2005-2006", "imageOnly": /2005|2006/i },
    { "publisher": "Inter", "title": "From one star to another: Nerazzurri history", "url": "https://www.inter.it/en/news/scudetto-inter-history-second-star", "imageOnly": /2005|2006/i },
    { "publisher": "FIGC", "title": "Abete sulle intercettazioni: attenzione e trasparenza", "url": "https://www.figc.it/it/federazione/news/abete-sulle-intercettazioni-dalla-figc-massima-attenzione-e-trasparenza-x5hjqpr0" }
  ],
  "\u0647\u062F\u0641 \u0625\u0646\u062C\u0644\u062A\u0631\u0627 1966": [
    { "publisher": "FIFA", "title": "Hurst hammers his way into history", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1966england/news/hurst-hammers-his-way-into-history-2878688" },
    { "publisher": "FIFA", "title": "The Finals that made history", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/the-finals-that-made-history", "imageExclude": /179276c382cafb00/i },
    { "publisher": "FIFA", "title": "Hurst: It was at least one metre over the line", "url": "https://inside.fifa.com/news/the-debate-goes-on-2813334" },
    { "publisher": "FIFA", "title": "The late heroes of the World Cup", "url": "https://inside.fifa.com/tournaments/mens/worldcup/2018russia/news/the-late-heroes-of-the-world-cup" },
    { "publisher": "FIFA", "title": "Remembering Bobby Moore", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1966england/news/remembering-bobby-moore-2017217" }
  ],
  "\u0643\u0627\u0631\u062B\u0629 \u0647\u064A\u0644\u0632\u0628\u0631\u0629": [
    { "publisher": "Liverpool FC", "title": "35 years on \u2013 Never forgotten", "url": "https://www.liverpoolfc.com/news/35-years-never-forgotten", "imageExclude": /./ },
    { "publisher": "Liverpool FC", "title": "LFC remembers the 97 on 35th anniversary of Hillsborough", "url": "https://www.liverpoolfc.com/news/lfc-remembers-97-35th-anniversary-hillsborough" },
    { "publisher": "Liverpool FC", "title": "LFC pays respects on 36th anniversary of Hillsborough tragedy", "url": "https://www.liverpoolfc.com/news/lfc-pays-respects-36th-anniversary-hillsborough-tragedy", "excludeFacts": true },
    { "publisher": "Liverpool FC", "title": "LFC pays respects on 37th anniversary of Hillsborough tragedy", "url": "https://www.liverpoolfc.com/news/liverpool-fc-pays-respects-37th-anniversary-hillsborough-tragedy" },
    { "publisher": "Liverpool FC", "title": "Everton FC unveils new permanent Hillsborough memorial", "url": "https://www.liverpoolfc.com/news/everton-fc-unveils-new-permanent-hillsborough-memorial" }
  ],
  "\u0643\u0627\u0631\u062B\u0629 \u0645\u0644\u0639\u0628 \u0647\u064A\u0633\u0644": [
    { "publisher": "UEFA", "title": "1984/85: Football mourns Heysel victims", "url": "https://www.uefa.com/uefachampionsleague/news/0253-0d7b1e29a07a-96de9655acd4-1000--1984-85-football-mourns-heysel-victims/", "imageExclude": /./ },
    { "publisher": "UEFA", "title": "Never again: Michel Platini on the 30th anniversary of Heysel", "url": "https://uefa.com/insideuefa/about-uefa/news/0253-0d802a759230-064ec465df9c-1000--never-again-michel-platini-on-the-30th-anniversary-of-heysel/" },
    { "publisher": "Juventus", "title": "Verso Altrove \u2013 In memory of the victims of Heysel", "url": "https://www.juventus.com/en/news/articles/verso-altrove-in-memory-of-the-victims-of-heysel", "factInclude": /May 29, 1985|39 people|non-violence|collective memory/i },
    { "publisher": "Liverpool FC", "title": "Forever Bound memorial unveiled to mark Heysel anniversary", "url": "https://www.liverpoolfc.com/news/forever-bound-memorial-unveiled-mark-heysel-anniversary" }
  ],
  "\u0643\u0627\u0631\u062B\u0629 \u0633\u0648\u0628\u0631\u063A\u0627 \u0627\u0644\u062C\u0648\u064A\u0629": [
    { "publisher": "UEFA", "title": "Struggling Torino look for a grand gesture", "url": "https://www.uefa.com/news-media/news/01d9-0f85bb5ed68b-d24a9de4a5bf-1000--struggling-torino-look-for-a-grand-gesture/", "factInclude": /Superga|Grande Torino|Mazzola|1940s|1947|Benfica|31 people|18 players|five successive|93 matches|Hungary/i },
    { "publisher": "Torino FC", "title": "The tragedy of Superga", "url": "https://www.torinofc.it/en/storia/tragedy-superga" },
    { "publisher": "FIGC", "title": "Superga Tragedy: The Grande Torino side is a true national monument", "url": "https://www.figc.it/en/figc/news/superga-tragedy-gravina-the-grande-torino-side-is-a-true-national-monument-c4742zzf" }
  ],
  "\u0627\u0644\u0628\u0631\u0627\u0632\u064A\u0644 \u0636\u062F \u0623\u0644\u0645\u0627\u0646\u064A\u0627 (\u0643\u0623\u0633 \u0627\u0644\u0639\u0627\u0644\u0645 2014)": [
    { "publisher": "FIFA", "title": "One year on: Germany's seventh heaven", "url": "https://inside.fifa.com/tournaments/mens/worldcup/2014brazil/news/one-year-on-germany-s-seventh-heaven-2662009" },
    { "publisher": "FIFA", "title": "Germans reign as Brazil thrills the world", "url": "https://inside.fifa.com/tournaments/mens/worldcup/2014brazil/news/germans-reign-as-brazil-thrills-the-world-2404806" },
    { "publisher": "FIFA", "title": "Ten standout World Cup matches from the past decade", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/ten-standout-world-cup-matches-from-the-past-decade" }
  ],
  "\u0645\u0627\u0631\u0627\u0643\u0627\u0646\u0627\u0632\u0648 1950": [
    { "publisher": "FIFA", "title": "Maracana: Seven momentous matches from its 70 years", "url": "https://inside.fifa.com/news/maracana-seven-momentous-matches-from-its-70-years", "imageOnly": /1950|maracana/i },
    { "publisher": "FIFA", "title": "The Finals that made history", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/the-finals-that-made-history" },
    { "publisher": "FIFA", "title": "El silencio del Maracan\xE1 en Brasil 1950", "url": "https://inside.fifa.com/es/tournaments/mens/worldcup/1950brazil/news/videotecamundialista-22-marzo-2933972" },
    { "publisher": "FIFA", "title": "AUF celebrates 120th anniversary", "url": "https://inside.fifa.com/news/auf-celebrates-120th-anniversary-3069452", "imageOnly": /ghiggia|1950|maracana/i }
  ],
  "\u0645\u0628\u0627\u0631\u0627\u0629 \u0627\u0644\u0642\u0631\u0646 1970": [
    { "publisher": "FIFA", "title": "Joy and pain as Rivera settles Game of the Century", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1970mexico/news/joy-and-pain-as-rivera-settles-game-of-the-century-2833346" },
    { "publisher": "FIFA", "title": "Der Kaiser turns 75", "url": "https://inside.fifa.com/en/news/der-kaiser-turns-75" },
    { "publisher": "FIFA", "title": "Maradona, Socrates, Voller and hallowed Azteca turf", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1986mexico/news/maradona-socrates-voller-and-hallowed-azteca-turf-2803984" }
  ],
  "\u0645\u0646\u062A\u062E\u0628 \u0627\u0644\u0628\u0631\u0627\u0632\u064A\u0644 1970": [
    { "publisher": "FIFA", "title": "Brazil's history-making Hurricane", "url": "https://inside.fifa.com/news/brazil-s-history-making-hurricane-2865951" },
    { "publisher": "FIFA", "title": "Captain\u2019s clincher earns Brazil immortality", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1970mexico/news/captain-s-clincher-earns-brazil-immortality-2804373" },
    { "publisher": "FIFA", "title": "FIFA President pays tribute to Pel\xE9 one year on", "url": "https://inside.fifa.com/organisation/president/news/fifa-president-pays-tribute-to-pele-one-year-on-from-his-passing" }
  ],
  "\u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0648\u0646 \u0648\u0627\u0644\u0623\u0631\u062C\u0646\u062A\u064A\u0646 1990": [
    { "publisher": "FIFA", "title": "Stage set for a San Siro shock", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1990italy/news/stage-set-for-a-san-siro-shock-2862314" },
    { "publisher": "FIFA", "title": "Classic curtain-raisers remembered", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/classic-curtain-raisers-remembered-as-qatar-2022-countdown-continues" },
    { "publisher": "CAF", "title": "Cameroonian legends reflect on CHAN 2020", "url": "https://www.cafonline.com/caf-african-nations-championship/news/cameroonian-legends-reflect-on-total-chan-2020/" }
  ],
  "\u0627\u0644\u0633\u0646\u063A\u0627\u0644 \u0648\u0641\u0631\u0646\u0633\u0627 2002": [
    { "publisher": "FIFA", "title": "Diouf: Senegal's win over France is the World Cup's greatest", "url": "https://inside.fifa.com/news/diouf-interview-senegal-france-2002-fifa-world-cup" },
    { "publisher": "FIFA", "title": "Classic curtain-raisers remembered", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/classic-curtain-raisers-remembered-as-qatar-2022-countdown-continues" },
    { "publisher": "CAF", "title": "Senegal troops inspired by stalwart Cisse", "url": "https://www.cafonline.com/news/senegal-troops-inspired-by-stalwart-cisse/" }
  ],
  "\u0627\u0644\u0645\u063A\u0631\u0628 \u0641\u064A \u0643\u0623\u0633 \u0627\u0644\u0639\u0627\u0644\u0645 2022": [
    { "publisher": "CAF", "title": "Morocco aim to make World Cup history again after 2022 breakthrough", "url": "https://www.cafonline.com/fifa-world-cup/news/morocco-aim-to-make-world-cup-history-again-after-2022-breakthrough/", "imageOnly": /2022|jioh8ccf5ow0xbitcihp|1245514659|bounou3/i },
    { "publisher": "CAF", "title": "Stat Attack: Morocco", "url": "https://www.cafonline.com/news/stat-attack-morocco/" },
    { "publisher": "FIFA", "title": "Moroccan football\u2019s continuing success", "url": "https://inside.fifa.com/advancing-football/fifa-forward/news/moroccan-footballs-continuing-success" },
    { "publisher": "FIFA", "title": "Morocco make history at Qatar 2022", "url": "https://inside.fifa.com/blogs//fwc-2022-live-blog-vi-en", "excludeFacts": true, "imageOnly": /morocco|bounou|en-nesyri|hakimi/i },
    { "publisher": "FIFA", "title": "Bounou: There's not a bad national team in Africa", "url": "https://inside.fifa.com/news/bounou-morocco-fifa-world-cup-qualifiers-interview", "imageOnly": /bounou|morocco/i }
  ],
  "\u0631\u064A\u0645\u0648\u0646\u062A\u0627\u062F\u0627 \u0628\u0631\u0634\u0644\u0648\u0646\u0629 2017": [
    { "publisher": "UEFA", "title": "Barcelona make history with stunning comeback", "url": "https://www.uefa.com/uefachampionsleague/news/0237-0e966c1b69f6-14f87a701fd9-1000--barcelona-make-history-with-stunning-comeback/" },
    { "publisher": "UEFA", "title": "How Barcelona tore up the history books", "url": "https://uefa.com/uefachampionsleague/news/newsid=2447822.html" },
    { "publisher": "FC Barcelona", "title": "Two years since the historic comeback against PSG", "url": "https://www.fcbarcelona.com/en/football/first-team/news/1088764/two-years-since-the-historic-comeback-against-psg/featured" }
  ],
  "\u0631\u064A\u0645\u0648\u0646\u062A\u0627\u062F\u0627 \u0631\u0648\u0645\u0627 2018": [
    { "publisher": "UEFA", "title": "Roma stun Barcelona to reach semi-finals", "url": "https://www.uefa.com/uefachampionsleague/news/0244-0e9cca96247f-6f619a17c764-1000--roma-stun-barcelona-to-reach-semi-finals/" },
    { "publisher": "UEFA", "title": "Greatest Champions League comebacks", "url": "https://www.uefa.com/uefachampionsleague/news/0253-0d81208b1748-92fe774865cf-1000--greatest-champions-league-comebacks-la-remontada-liverpool-vs-b/" },
    { "publisher": "AS Roma", "title": "Roma 3-0 Barcelona: Match report, reaction and key statistics", "url": "https://www.asroma.com/en/news/39930/roma-3-0-barcelona-match-report-reaction-and-key-statistics" },
    { "publisher": "AS Roma", "title": "Juan Jesus's epic reflection on Barcelona night", "url": "https://www.asroma.com/en/news/57951/we-are-not-11-we-are-an-empire-juan-jesuss-epic-reflection-on-barca-night" }
  ],
  "\u0631\u064A\u0645\u0648\u0646\u062A\u0627\u062F\u0627 \u0644\u064A\u0641\u0631\u0628\u0648\u0644 2019": [
    { "publisher": "UEFA", "title": "Liverpool 4-0 Barcelona: Champions League at a glance", "url": "https://www.uefa.com/uefachampionsleague/news/0251-0e99aae66a0d-4ef82ebc84f0-1000--liverpool-4-0-barcelona-champions-league-at-a-glance/" },
    { "publisher": "UEFA", "title": "The best comebacks in UEFA Champions League history", "url": "https://www.uefa.com/uefachampionsleague/news/026f-13d651b2ebbc-1bb832e7401c-1000--best-champions-league-comebacks/" },
    { "publisher": "UEFA", "title": "2018/19: The best pair of Champions League semi-finals", "url": "https://www.uefa.com/uefachampionsleague/news/0274-14f2207191c2-31a2ab4d6dae-1000--2018-19-the-best-pair-of-semis-ever/" },
    { "publisher": "UEFA", "title": "Cl\xE1sicos de la Champions League: Liverpool 4-0 Barcelona", "url": "https://es.uefa.com/uefachampionsleague/news/025d-0f557066200f-0c1627268ac8-1000--clasicos-de-la-uefa-champions-league-liverpool-barcelona-4-0/" }
  ],
  "\u0627\u0644\u062C\u0632\u0627\u0626\u0631 \u0628\u0637\u0644\u0629 \u0623\u0641\u0631\u064A\u0642\u064A\u0627 1990": [
    { "publisher": "CAF", "title": "AFCON opening matches favour the hosts", "url": "https://www.cafonline.com/afcon2025/news/afcon-opening-matches-favour-the-hosts-can-morocco-continue-the-tradition/" },
    { "publisher": "FIFA", "title": "Madjer, une marque d\xE9pos\xE9e", "url": "https://inside.fifa.com/fr/news/madjer-une-marque-deposee-881275" },
    { "publisher": "CAF", "title": "CHAN is an important platform to discover new African stars \u2013 Rabah Madjer", "url": "https://www.cafonline.com/caf-african-nations-championship/news/chan-is-an-important-platform-to-discover-new-african-stars-rabah-madjer/" },
    { "publisher": "CAF", "title": "La cr\xE8me des footballeurs issus des villes h\xF4tes du CHAN 2022", "url": "https://www.cafonline.com/fr/championnat-dafrique-des-nations/news/la-creme-des-footballeurs-issus-des-villes-hotes-du-chan-totalenergies-2022/" }
  ],
  "\u0627\u0644\u062C\u0632\u0627\u0626\u0631 \u0628\u0637\u0644\u0629 \u0623\u0641\u0631\u064A\u0642\u064A\u0627 2019": [
    { "publisher": "CAF", "title": "A year ago, Algeria ruled the continent", "url": "https://www.cafonline.com/caf-africa-cup-of-nations/news/a-year-ago-algeria-ruled-the-continent" },
    { "publisher": "CAF", "title": "Night of contrasting emotions as Senegal mourn, Algeria celebrate", "url": "https://www.cafonline.com/afcon2025/news/night-of-contrasting-emotions-as-senegal-mourn-algeria-celebrate/" },
    { "publisher": "FIFA", "title": "Argelia, y su ascenso tras el t\xEDtulo", "url": "https://inside.fifa.com/es/fifa-world-ranking/men/news/argelia-sube-28-puestos-tras-proclamarse-campeona-de-africa-3046316" }
  ]
});
var TOPIC_IMAGE_INCLUDE = Object.freeze({
  "\u0631\u064A\u0627\u0644 \u0645\u062F\u0631\u064A\u062F": /real madrid|madrid|bernab[eé]u|di st[eé]fano|pusk[aá]s/i,
  "\u0627\u0644\u0646\u0627\u062F\u064A \u0627\u0644\u0623\u0647\u0644\u064A": /al ahly|alahly|ahly|aboutrika|أهلي/i,
  "\u0648\u0641\u0627\u0642 \u0633\u0637\u064A\u0641": /setif|s[eé]tif|entente|وفاق/i,
  "\u062F\u0648\u0631\u064A \u0623\u0628\u0637\u0627\u0644 \u0623\u0648\u0631\u0648\u0628\u0627": /champions league|european cup|real madrid|liverpool|milan|bayern|barcelona/i,
  "\u0631\u0627\u0628\u062D \u0645\u0627\u062C\u0631": /madjer|rabah|porto|algeria/i,
  "\u0623\u0644\u064A\u0643\u0633 \u0641\u064A\u0631\u063A\u0633\u0648\u0646": /ferguson|manchester united|man united|old trafford/i,
  "\u0645\u0644\u062D\u0645\u0629 \u0625\u0633\u0637\u0646\u0628\u0648\u0644 2005": /istanbul|liverpool|milan|gerrard|dudek|2005/i,
  "\u0643\u0627\u0631\u062B\u0629 \u0645\u064A\u0648\u0646\u062E \u0627\u0644\u062C\u0648\u064A\u0629": /munich|manchester united|busby|babes|1958/i,
  "\u0628\u0631\u0634\u0644\u0648\u0646\u0629": /barcelona|bar[cç]a|camp nou|blaugrana/i,
  "\u0644\u064A\u0641\u0631\u0628\u0648\u0644": /liverpool|anfield|reds/i,
  "\u0623\u064A\u0627\u0643\u0633 \u0623\u0645\u0633\u062A\u0631\u062F\u0627\u0645": /ajax|amsterdam|cruyff/i,
  "\u0645\u0648\u0644\u0648\u062F\u064A\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631": /mouloudia|mc alger|mca|مولودية/i,
  "\u0634\u0628\u064A\u0628\u0629 \u0627\u0644\u0642\u0628\u0627\u0626\u0644": /js kabylie|kabylie|jsk|شبيبة/i,
  "\u0646\u0627\u062F\u064A \u0628\u0648\u0631\u062A\u0648": /porto|drag[ãa]o|dragons/i,
  "\u0646\u0627\u062F\u064A \u0628\u0646\u0641\u064A\u0643\u0627": /benfica|eus[eé]bio|águias|aguilas/i,
  "\u0643\u0623\u0633 \u0627\u0644\u0639\u0627\u0644\u0645 \u0644\u0643\u0631\u0629 \u0627\u0644\u0642\u062F\u0645": /world cup|worldcup|jules rimet|world champions/i,
  "\u0643\u0623\u0633 \u0623\u0645\u0645 \u0623\u0641\u0631\u064A\u0642\u064A\u0627": /afcon|africa cup|african cup|caf africa/i,
  "\u0643\u0648\u0628\u0627 \u0623\u0645\u0631\u064A\u0643\u0627": /copa am[eé]rica|conmebol/i,
  "\u062F\u0648\u0631\u064A \u0623\u0628\u0637\u0627\u0644 \u0623\u0641\u0631\u064A\u0642\u064A\u0627": /caf champions|african cup|champions league/i,
  "\u0643\u0623\u0633 \u0627\u0644\u0639\u0627\u0644\u0645 \u0644\u0644\u0623\u0646\u062F\u064A\u0629": /club world cup|intercontinental|corinthians|real madrid/i,
  "\u0627\u0644\u062F\u0648\u0631\u064A \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A \u0627\u0644\u0645\u0645\u062A\u0627\u0632": /premier league|manchester united|brian deane/i,
  "\u0627\u0644\u062F\u0648\u0631\u064A \u0627\u0644\u0625\u0633\u0628\u0627\u0646\u064A": /laliga|la liga|espanyol|barcelona|real madrid|liga/i,
  "\u0644\u062E\u0636\u0631 \u0628\u0644\u0648\u0645\u064A": /belloumi|algeria|بلومي/i,
  "\u0632\u064A\u0646 \u0627\u0644\u062F\u064A\u0646 \u0632\u064A\u062F\u0627\u0646": /zidane|zizou/i,
  "\u062F\u064A\u064A\u063A\u0648 \u0645\u0627\u0631\u0627\u062F\u0648\u0646\u0627": /maradona/i,
  "\u0628\u064A\u0644\u064A\u0647": /pel[eé]|edson arantes/i,
  "\u064A\u0648\u0647\u0627\u0646 \u0643\u0631\u0648\u064A\u0641": /cruyff|cruijff/i,
  "\u0641\u0631\u0627\u0646\u0632 \u0628\u0643\u0646\u0628\u0627\u0648\u0631": /beckenbauer|kaiser/i,
  "\u062C\u0648\u0631\u062C \u0648\u064A\u0627": /weah/i,
  "\u0635\u0627\u0645\u0648\u064A\u0644 \u0625\u064A\u062A\u0648": /eto.?o|eto’o|eto\'o/i,
  "\u062F\u064A\u062F\u064A\u064A\u0647 \u062F\u0631\u0648\u063A\u0628\u0627": /drogba/i,
  "\u0623\u0631\u0633\u064A\u0646 \u0641\u064A\u0646\u063A\u0631": /wenger|arsenal/i,
  "\u0643\u0627\u0631\u0644\u0648 \u0623\u0646\u0634\u064A\u0644\u0648\u062A\u064A": /ancelotti/i,
  "\u0628\u064A\u0628 \u063A\u0648\u0627\u0631\u062F\u064A\u0648\u0644\u0627": /guardiola|pep/i,
  "\u062C\u0648\u0632\u064A\u0647 \u0645\u0648\u0631\u064A\u0646\u064A\u0648": /mourinho/i,
  "\u062C\u0645\u0627\u0644 \u0628\u0644\u0645\u0627\u0636\u064A": /belmadi|algeria|بلماضي|الجزائر/i,
  "\u0641\u0636\u064A\u062D\u0629 \u062E\u064A\u062E\u0648\u0646": /algeria|germany|gijon|belloumi|madjer/i,
  "\u0645\u0639\u062C\u0632\u0629 \u0644\u064A\u0633\u062A\u0631 \u0633\u064A\u062A\u064A 2016": /leicester|lcfc|vardy|mahrez|ranieri|morgan|schmeichel/i,
  "\u0645\u0639\u062C\u0632\u0629 \u0628\u064A\u0631\u0646 1954": /1954|bern|berne|germany|hungary|eckel|rahn/i,
  "\u0632\u0627\u0626\u064A\u0631 \u0648\u0631\u0643\u0644\u0629 1974": /zaire|za[iï]re|ilunga|mwepu|leopards/i,
  "\u0623\u0633\u062A\u0631\u0627\u0644\u064A\u0627 \u0648\u0633\u0627\u0645\u0648\u0627 \u0627\u0644\u0623\u0645\u0631\u064A\u0643\u064A\u0629 31-0": /australia|american samoa|samoa|thompson|salapu/i,
  "\u063A\u0627\u0646\u0627 \u0648\u0627\u0644\u0623\u0648\u0631\u0648\u063A\u0648\u0627\u064A 2010": /ghana|uruguay|suarez|su[aá]rez|gyan/i,
  "\u0642\u0636\u064A\u0629 \u0643\u0627\u0644\u062A\u0634\u064A\u0648\u0628\u0648\u0644\u064A": /calciopoli|figc|borrelli|juventus|inter|scudetto/i,
  "\u0647\u062F\u0641 \u0625\u0646\u062C\u0644\u062A\u0631\u0627 1966": /hurst|england|1966|wembley/i,
  "\u0643\u0627\u0631\u062B\u0629 \u0647\u064A\u0644\u0632\u0628\u0631\u0629": /hillsborough|memorial|97|never forgotten/i,
  "\u0643\u0627\u0631\u062B\u0629 \u0645\u0644\u0639\u0628 \u0647\u064A\u0633\u0644": /heysel|39|juventus|liverpool|memorial/i,
  "\u0643\u0627\u0631\u062B\u0629 \u0633\u0648\u0628\u0631\u063A\u0627 \u0627\u0644\u062C\u0648\u064A\u0629": /superga|torino|grande torino|mazzola/i,
  "\u0627\u0644\u0628\u0631\u0627\u0632\u064A\u0644 \u0636\u062F \u0623\u0644\u0645\u0627\u0646\u064A\u0627 (\u0643\u0623\u0633 \u0627\u0644\u0639\u0627\u0644\u0645 2014)": /brazil|germany|klose|kroos|schurrle|mineirao/i,
  "\u0645\u0627\u0631\u0627\u0643\u0627\u0646\u0627\u0632\u0648 1950": /maracana|maracanã|uruguay|brazil|ghiggia|1950/i,
  "\u0645\u0628\u0627\u0631\u0627\u0629 \u0627\u0644\u0642\u0631\u0646 1970": /rivera|beckenbauer|italy|germany|1970|azteca/i,
  "\u0645\u0646\u062A\u062E\u0628 \u0627\u0644\u0628\u0631\u0627\u0632\u064A\u0644 1970": /1970|jairzinho|carlos alberto|mexico/i,
  "\u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0648\u0646 \u0648\u0627\u0644\u0623\u0631\u062C\u0646\u062A\u064A\u0646 1990": /cameroon|argentina|omam|1990|maradona/i,
  "\u0627\u0644\u0633\u0646\u063A\u0627\u0644 \u0648\u0641\u0631\u0646\u0633\u0627 2002": /senegal|france|diouf|diop|2002/i,
  "\u0627\u0644\u0645\u063A\u0631\u0628 \u0641\u064A \u0643\u0623\u0633 \u0627\u0644\u0639\u0627\u0644\u0645 2022": /morocco|hakimi|bounou|en-nesyri|spain|portugal/i,
  "\u0631\u064A\u0645\u0648\u0646\u062A\u0627\u062F\u0627 \u0628\u0631\u0634\u0644\u0648\u0646\u0629 2017": /barcelona|barça|neymar|sergi roberto|psg|paris/i,
  "\u0631\u064A\u0645\u0648\u0646\u062A\u0627\u062F\u0627 \u0631\u0648\u0645\u0627 2018": /roma|dzeko|džeko|manolas|de rossi/i,
  "\u0631\u064A\u0645\u0648\u0646\u062A\u0627\u062F\u0627 \u0644\u064A\u0641\u0631\u0628\u0648\u0644 2019": /liverpool|anfield|origi|wijnaldum|alexander-arnold/i,
  "\u0627\u0644\u062C\u0632\u0627\u0626\u0631 \u0628\u0637\u0644\u0629 \u0623\u0641\u0631\u064A\u0642\u064A\u0627 1990": /algeria|madjer|menad|1990/i,
  "\u0627\u0644\u062C\u0632\u0627\u0626\u0631 \u0628\u0637\u0644\u0629 \u0623\u0641\u0631\u064A\u0642\u064A\u0627 2019": /algeria|belmadi|bounedjah|mahrez|2019|الجزائر/i
});
var META_LINE = /دفتر الوقائع|تعليمات الكتابة|عدد الكلمات|الكلمات المطلوبة|كلمة في الملف|رفضت المسودة|إليك\s+(?:مقال|ملف)|فيما يلي\s+(?:مقال|ملف)/i;
var SOURCE_CHALLENGE = /security service to protect itself|cloudflare ray id|access denied|captcha|verify you are human|enable javascript and cookies/i;
var FACT_NOISE = /cookie|newsletter|sign up|subscribe|advertisement|all rights reserved|download the app|follow us|article body|article summary|corps de l'article|cuerpo del artículo|related articles|read also|watch live|video unavailable|copyright|©|privacy policy/i;
var FACT_TOPIC = /كرة|نادي|منتخب|مباراة|بطولة|كأس|دوري|هدف|لاعب|مدرب|football|soccer|fifa|uefa|caf|club|team|match|final|goal|player|coach|manager|champion|league|cup|title|futebol|clube|jogo|golo|campeonato|foot|équipe|match|but|coupe|championnat|entraîneur|partido|equipo|gol|entrenador|plane|aeroplane|crash|fans|supporters|fußball|fussball|spiel|sieg|mannschaft|weltmeisterschaft|gijon/i;
var FACT_KNOWN_ERROR = /Cameroon stunned defending champions Argentina 1-0 in USA 1994|In a volcanic, 16-1 upset|first time an African team emerged victorious at a World Cup/i;
var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function norm(value) {
  return cleanText(value).normalize("NFKD").replace(new RegExp("\\p{M}+", "gu"), "").replace(/[إأآٱ]/g, "\u0627").replace(/ى/g, "\u064A").replace(/ة/g, "\u0647").toLowerCase();
}
function decodeHtml(value) {
  const table = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "\u2019", lsquo: "\u2018", rdquo: "\u201D", ldquo: "\u201C", hellip: "\u2026", ndash: "\u2013", mdash: "\u2014", eacute: "\xE9", egrave: "\xE8", agrave: "\xE0", ccedil: "\xE7", oacute: "\xF3", aacute: "\xE1", iacute: "\xED", uacute: "\xFA", ouml: "\xF6", uuml: "\xFC", auml: "\xE4", szlig: "\xDF", laquo: "\xAB", raquo: "\xBB", times: "\xD7", deg: "\xB0", middot: "\xB7" };
  return String(value ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]+);/gi, (all, entity) => {
    if (table[entity.toLowerCase()]) return table[entity.toLowerCase()];
    const hex = entity[1]?.toLowerCase() === "x";
    const number = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (!Number.isFinite(number) || number < 0 || number > 1114111) return all;
    try {
      return String.fromCodePoint(number);
    } catch {
      return all;
    }
  });
}
function htmlAttributes(tag) {
  const result = {};
  for (const match of String(tag || "").matchAll(/([:\w-]+)\s*=\s*(["'])([\s\S]*?)\2/g)) result[match[1].toLowerCase()] = decodeHtml(match[3]);
  return result;
}
function officialArticleText(html) {
  const source = String(html || "").replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<style\b[\s\S]*?<\/style>/gi, " ").replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ");
  const extract = (scope) => [...scope.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((match) => cleanText(decodeHtml(match[2]))).filter((text) => text.length >= 40 && !FACT_NOISE.test(text) && !/lp-|data-reverse|var\(--|@media|recaptcha|email address:|first name:|last name:/i.test(text)).join("\n");
  const preferred = source.match(/<article\b[^>]*>[\s\S]*?<\/article>/i)?.[0] || source.match(/<main\b[^>]*>[\s\S]*?<\/main>/i)?.[0] || "";
  const first = extract(preferred);
  if (wordCount(first) >= 100) return first.slice(0, 3e4);
  return extract(source).slice(0, 3e4);
}
function officialImageKey(value) {
  try {
    const url = new URL(value);
    const fifaAsset = url.pathname.match(/^\/m\/([^/]+)/i);
    if (/digitalhub\.fifa\.com$/i.test(url.hostname) && fifaAsset) return `${url.hostname}/m/${fifaAsset[1]}`.toLowerCase();
    const path = url.pathname.replace(/\/format\/[^/]+\//gi, "/").replace(/\/(?:thumb|thumbnail)\//gi, "/").replace(/\/{2,}/g, "/");
    if (/^(?:www\.)?fcbarcelona\.com$/i.test(url.hostname)) return `fcbarcelona${path.replace(/^\/(?:fcbarcelona\/)?photo(?:-resources)?\//i, "/")}`.toLowerCase();
    if (/^(?:images\.copaamerica\.com|copaamerica-imagens-prod\.s3\.sa-east-1\.amazonaws\.com)$/i.test(url.hostname)) return `copaamerica${path}`.toLowerCase();
    if (/^(?:resources\.premierleague\.com|resources\.premierleague\.pulselive\.com)$/i.test(url.hostname)) {
      return `premierleague/${path.split("/").pop()}`.toLowerCase();
    }
    if (/^(?:images\.ctfassets\.net|contentfulproxy\.stadion\.io)$/i.test(url.hostname)) return `contentful${path}`.toLowerCase();
    return `${url.hostname}${path}`.toLowerCase();
  } catch {
    return String(value || "").split("?")[0].toLowerCase();
  }
}
function officialArticleImages(html, pageUrl) {
  const source = String(html || ""), candidates = [];
  const add = (raw, alt = "") => {
    try {
      const url = new URL(String(raw || "").trim(), pageUrl);
      if (url.hostname.toLowerCase() === "contentfulproxy.stadion.io") url.hostname = "images.ctfassets.net";
      const fifaTransform = url.hostname.toLowerCase() === "digitalhub.fifa.com" && /^\/transform\//i.test(url.pathname);
      if (url.protocol !== "https:" || !fifaTransform && !/\.(?:jpe?g|png|webp)(?:$|\?)/i.test(url.href) || /[?&]format=avif(?:&|$)/i.test(url.href)) return;
      url.hash = "";
      url.pathname = url.pathname.replace(/\/{2,}/g, "/");
      const text = `${url.pathname} ${url.search} ${alt}`;
      if (/(?:^|[\/_\-.])(?:logos?|icons?|favicons?|sprites?|placeholders?|defaults?|fallbacks?|generic|avatars?|flags?)(?:[\/_\-.]|$)|\/share\/|variant64x64|(?:width|w|height|h)(?:=|%3A)(?:[1-9]|[1-9]\d|1[01]\d|12[0-8])(?:\D|$)/i.test(text)) return;
      if (/\/m\/605981858ebaad97\/|129802200HC016_FIFA_Executi|\/media\/e5joy0ul\/cafonline\.jpg/i.test(url.href)) return;
      if (/\/images\/og\.png$/i.test(url.pathname) || /calendar-sidebar|newsletter|never-miss/i.test(text)) return;
      candidates.push({ url: url.href, alt: cleanText(alt), key: officialImageKey(url.href) });
    } catch {
    }
  };
  for (const match of source.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = htmlAttributes(match[0]), kind = String(attrs.property || attrs.name || "").toLowerCase();
    if (["og:image", "og:image:url", "twitter:image", "twitter:image:src"].includes(kind)) add(attrs.content, attrs["og:image:alt"] || attrs["twitter:image:alt"] || "");
  }
  const preferred = source.match(/<article\b[^>]*>[\s\S]*?<\/article>/i)?.[0] || source.match(/<main\b[^>]*>[\s\S]*?<\/main>/i)?.[0] || source;
  for (const picture of preferred.matchAll(/<picture\b[^>]*>[\s\S]*?<\/picture>/gi)) {
    const imgTag = picture[0].match(/<img\b[^>]*>/i)?.[0] || "";
    const imgAttrs = htmlAttributes(imgTag), alt = imgAttrs.alt || imgAttrs.title || "";
    for (const source2 of picture[0].matchAll(/<source\b[^>]*>/gi)) {
      const attrs = htmlAttributes(source2[0]);
      const raw = String(attrs.srcset || "").split(",")[0].trim().split(/\s+/)[0];
      if (raw) add(raw, alt);
    }
  }
  for (const match of preferred.matchAll(/<img\b[^>]*>/gi)) {
    const attrs = htmlAttributes(match[0]);
    add(attrs.src || attrs["data-src"] || attrs["data-original"], attrs.alt || attrs.title || "");
  }
  const decodedPreferred = decodeHtml(preferred);
  for (const match of decodedPreferred.matchAll(/url\(\s*['"]?(https?:\/\/[^)'"\s]+)['"]?\s*\)/gi)) {
    const nearby = decodedPreferred.slice(match.index, match.index + 2500);
    const caption = nearby.match(/<(?:h[1-6]|figcaption)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|figcaption)>/i)?.[1] || "";
    add(match[1], cleanText(caption.replace(/<[^>]+>/g, " ")));
  }
  const unique = /* @__PURE__ */ new Map();
  for (const candidate of candidates) {
    if (!unique.has(candidate.key)) unique.set(candidate.key, { url: candidate.url, alt: candidate.alt });
    else if (!unique.get(candidate.key).alt && candidate.alt) unique.get(candidate.key).alt = candidate.alt;
  }
  return [...unique.values()].slice(0, 24);
}
function officialFactSentences(text, include) {
  const output = [], seen = /* @__PURE__ */ new Set();
  const lines = String(text || "").split(/\r?\n/).flatMap((line) => line.split(/(?<=[.!؟?])\s+/));
  for (const line of lines) {
    const sentence = cleanText(line).replace(/\s+/g, " ").trim();
    if (sentence.length < 45 || sentence.length > 650 || FACT_NOISE.test(sentence) || FACT_KNOWN_ERROR.test(sentence) || !FACT_TOPIC.test(sentence)) continue;
    if (include && !include.test(sentence)) continue;
    const key = norm(sentence);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    output.push(sentence);
    if (output.length >= 16) break;
  }
  return output;
}
async function fetchOfficialText(url, options = {}) {
  const response = await (options.fetchImpl || fetch)(url, {
    headers: {
      "User-Agent": "KorovaHistoryArticles/1.0",
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "en,fr;q=0.9,ar;q=0.8,pt;q=0.7,es;q=0.6"
    },
    signal: AbortSignal.timeout(options.timeoutMs || 4e4)
  });
  const html = await response.text();
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status} \u0645\u0646 ${new URL(url).hostname}`);
    error.status = response.status;
    throw error;
  }
  return { html, finalUrl: response.url || url };
}
async function fetchOfficialSources(topic, options = {}) {
  const definitions = topic.officialSources || OFFICIAL_TOPIC_SOURCES[topic.name] || [];
  if (!definitions.length) throw new Error(`NO_OFFICIAL_SOURCES: \u0644\u0627 \u062A\u0648\u062C\u062F \u0645\u0635\u0627\u062F\u0631 \u0631\u0633\u0645\u064A\u0629 \u0645\u0633\u062C\u0644\u0629 \u0644\u0640 ${topic.name}.`);
  const fetchText = options.fetchText || ((url) => fetchOfficialText(url, options));
  const fetched = [], errors = [];
  for (const definition of definitions) {
    try {
      const result = await fetchText(definition.url);
      const html = typeof result === "string" ? result : String(result?.html || "");
      const finalUrl = typeof result === "object" && result?.finalUrl ? result.finalUrl : definition.url;
      if (!html) throw new Error(`SOURCE_UNAVAILABLE: ${new URL(definition.url).hostname}`);
      const text = officialArticleText(html);
      if (SOURCE_CHALLENGE.test(html) && wordCount(text) < 120) throw new Error(`SOURCE_UNAVAILABLE: ${new URL(definition.url).hostname}`);
      const facts = officialFactSentences(text, definition.factInclude);
      const images = officialArticleImages(html, finalUrl);
      const source = { ...definition, url: definition.url, finalUrl, text, facts, images };
      fetched.push(source);
      if (wordCount(text) < 60 || facts.length < 2) errors.push({ url: definition.url, error: "\u0646\u0635 \u0627\u0644\u0645\u0635\u062F\u0631 \u0627\u0644\u0631\u0633\u0645\u064A \u063A\u064A\u0631 \u0643\u0627\u0641\u064D \u0644\u0644\u0648\u0642\u0627\u0626\u0639." });
    } catch (error) {
      errors.push({ url: definition.url, error: String(error?.message || error).slice(0, 220) });
    }
  }
  const factSources = fetched.filter((source) => !source.excludeFacts && wordCount(source.text) >= 60 && source.facts.length >= 2);
  if (factSources.length < 2) {
    const error = new Error(`OFFICIAL_FACTS_INSUFFICIENT: \u0627\u0644\u0645\u0635\u0627\u062F\u0631 \u0627\u0644\u0635\u0627\u0644\u062D\u0629 \u0644\u0644\u0648\u0642\u0627\u0626\u0639 ${factSources.length}/2 \u0644\u0640 ${topic.name}.`);
    error.details = errors;
    error.fetched = fetched.map((source) => ({ url: source.url, words: wordCount(source.text), facts: source.facts.length, images: source.images.length }));
    throw error;
  }
  const raw = factSources.map((source) => source.text).join("\n\n").slice(0, 45e3);
  const packet = factSources.map((source) => `\u0627\u0644\u0645\u0635\u062F\u0631 \u0627\u0644\u0631\u0633\u0645\u064A: ${source.publisher} \u2014 ${source.title}
${source.facts.map((fact) => `- ${fact}`).join("\n")}`).join("\n\n");
  return { topic, fetched, factSources, facts: { raw, packet }, sourceErrors: errors };
}
async function verifyOfficialImage(image, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  for (const method of ["HEAD", "GET"]) {
    try {
      const response = await fetchImpl(image.url, {
        method,
        headers: method === "GET" ? { Range: "bytes=0-2047", "User-Agent": "KorovaHistoryImageCheck/1.0" } : { "User-Agent": "KorovaHistoryImageCheck/1.0" },
        signal: AbortSignal.timeout(options.imageTimeoutMs || 2e4)
      });
      if (!response.ok && method === "HEAD") continue;
      if (!response.ok) return false;
      const mime = String(response.headers.get("content-type") || "").toLowerCase();
      if (method === "HEAD" && !/^image\/(?:jpeg|jpg|png|webp)\b/.test(mime)) continue;
      if (method === "GET") {
        if (!/^image\/(?:jpeg|jpg|png|webp)\b/.test(mime)) return false;
        const body = await response.arrayBuffer();
        if (body.byteLength < 500) return false;
        const bytes = new Uint8Array(body, 0, Math.min(body.byteLength, 16));
        const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
        const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
        const webp = bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
        return jpeg || png || webp;
      }
    } catch {
      if (method === "GET") return false;
    }
  }
  return false;
}
async function selectOfficialImages(topic, official, options = {}) {
  const verify = options.verifyImage || ((image) => verifyOfficialImage(image, options));
  const selected = [], seen = /* @__PURE__ */ new Set();
  const candidates = official.fetched.flatMap((source) => source.images.filter((image) => {
    const value = `${image.url} ${image.alt || ""}`;
    const include = topic.imageInclude || TOPIC_IMAGE_INCLUDE[topic.name];
    const searchable = value.replace(/[-_]+/g, " ");
    const alt = String(image.alt || "").trim();
    const genericAlt = !alt || /^embed\b/i.test(alt) || /^[\w-]+\.(?:jpe?g|png|webp)$/i.test(alt);
    const dedicatedPage = Boolean(include && genericAlt && include.test(source.url.replace(/[-_]+/g, " ")));
    const explicitlyVetted = Boolean(source.imageInclude && source.imageInclude.test(value));
    const allowed = source.imageOnly ? source.imageOnly.test(value) : explicitlyVetted || !include || include.test(searchable) || dedicatedPage;
    return allowed && (!source.imageExclude || !source.imageExclude.test(value));
  }).map((image) => ({
    ...image,
    alt: image.alt || `${topic.name} \u2014 ${source.title}`,
    sourceUrl: source.url,
    sourceTitle: source.title,
    publisher: source.publisher
  })));
  for (const image of candidates) {
    if (selected.length >= 3) break;
    const key = officialImageKey(image.url);
    if (!key || seen.has(key)) continue;
    let valid = false;
    try {
      valid = await verify(image, topic);
    } catch {
      valid = false;
    }
    if (!valid) continue;
    seen.add(key);
    selected.push(image);
  }
  if (selected.length !== 3) throw new Error(`NO_RELEVANT_OFFICIAL_IMAGES: \u0627\u0644\u0635\u0648\u0631 \u0627\u0644\u0631\u0633\u0645\u064A\u0629 \u0627\u0644\u0645\u0624\u0643\u062F\u0629 ${selected.length}/3 \u0644\u0640 ${topic.name}.`);
  return selected;
}
function cleanGeneratedDraft(raw) {
  let text = String(raw || "").replace(/^\s*```(?:markdown|text)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  const firstHeading = text.search(/^#{2,3}\s/m);
  if (firstHeading > 0) text = text.slice(firstHeading);
  return text.split(/\r?\n/).filter((line) => !META_LINE.test(line)).join("\n").trim();
}
function numberSet2(value) {
  let text = String(value ?? "").replace(/[٠-٩]/g, (d) => String("\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669".indexOf(d))).replace(/[۰-۹]/g, (d) => String("\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9".indexOf(d)));
  for (let guard = 0; guard < 4; guard++) {
    const compact = text.replace(/(\d)[,\u066C\u202F\u00A0](?=\d{3}(?:\D|$))/g, "$1");
    if (compact === text) break;
    text = compact;
  }
  return new Set((text.match(/\d+(?:[.,]\d+)?/g) || []).map((n) => n.replace(",", ".")));
}
function comparisonWords2(value) {
  return norm(value).replace(/[^\p{L}\p{N}]+/gu, " ").split(/\s+/).filter(Boolean);
}
function createTextSanitizer(sourceRaw) {
  const sourceWords = comparisonWords2(sourceRaw), phrases = /* @__PURE__ */ new Set();
  for (let i = 0; i <= sourceWords.length - 12; i++) phrases.add(sourceWords.slice(i, i + 12).join(" "));
  const allowedNumbers = numberSet2(sourceRaw);
  const copied = (sentence) => {
    const words = comparisonWords2(sentence);
    for (let i = 0; i <= words.length - 12; i++) if (phrases.has(words.slice(i, i + 12).join(" "))) return true;
    return false;
  };
  return (text) => String(text || "").split(/\r?\n/).map((line) => {
    return line.split(/(?<=[.!؟])\s+/).filter((sentence) => {
      const unknown = [...numberSet2(sentence)].filter((n) => !allowedNumbers.has(n));
      return unknown.length === 0 && !copied(sentence);
    }).join(" ");
  }).filter((line) => line.trim()).join("\n").trim();
}
function dailyBlocks(text) {
  const blocks = [];
  let paragraph = [];
  const flush = () => {
    const value = paragraph.join(" ").replace(/\s+/g, " ").trim();
    if (value) blocks.push({ kind: "paragraph", text: value });
    paragraph = [];
  };
  for (const line of String(text || "").split(/\r?\n/)) {
    const heading = line.match(/^\s*(#{2,3})\s+(.+?)\s*$/);
    if (heading) {
      flush();
      blocks.push({ kind: "heading", text: heading[2].trim() });
    } else if (!line.trim()) flush();
    else paragraph.push(line.trim());
  }
  flush();
  return blocks;
}
function similarParagraph(a, b) {
  const left = new Set(comparisonWords2(a).filter((word) => word.length > 2));
  const right = new Set(comparisonWords2(b).filter((word) => word.length > 2));
  if (left.size < 7 || right.size < 7) return false;
  const intersection = [...left].filter((word) => right.has(word)).length;
  const union = (/* @__PURE__ */ new Set([...left, ...right])).size;
  return union > 0 && intersection / union >= 0.76;
}
function validateDailyText(text, facts) {
  const base = validateGeneratedText(text, facts.packet, facts.raw, { enforceMinWords: false });
  if (!base.ok) return base;
  const blocks = dailyBlocks(text);
  const headings = blocks.filter((block) => block.kind === "heading");
  const paragraphs = blocks.filter((block) => block.kind === "paragraph");
  const seenHeadings = /* @__PURE__ */ new Set();
  for (const heading of headings) {
    const key = norm(heading.text).replace(/[^\p{L}\p{N}]+/gu, " ");
    if (!key || seenHeadings.has(key)) return { ok: false, reason: "\u0639\u0646\u0648\u0627\u0646 \u0645\u0643\u0631\u0631 \u062F\u0627\u062E\u0644 \u0627\u0644\u0645\u0642\u0627\u0644", words: base.words };
    seenHeadings.add(key);
  }
  const seenParagraphs = /* @__PURE__ */ new Set();
  for (let i = 0; i < paragraphs.length; i++) {
    const key = norm(paragraphs[i].text).replace(/\s+/g, " ");
    if (seenParagraphs.has(key)) return { ok: false, reason: "\u0641\u0642\u0631\u0629 \u0645\u0643\u0631\u0631\u0629 \u062F\u0627\u062E\u0644 \u0627\u0644\u0645\u0642\u0627\u0644", words: base.words };
    seenParagraphs.add(key);
    for (let j = 0; j < i; j++) {
      if (similarParagraph(paragraphs[i].text, paragraphs[j].text)) return { ok: false, reason: "\u0641\u0642\u0631\u062A\u0627\u0646 \u062A\u0639\u064A\u062F\u0627\u0646 \u0627\u0644\u0641\u0643\u0631\u0629 \u0646\u0641\u0633\u0647\u0627", words: base.words };
    }
  }
  return { ...base, headings: headings.length, paragraphs: paragraphs.length };
}
function dailyPrompt(topic, facts, feedback = "") {
  return {
    system: "\u0623\u0646\u062A \u0643\u0627\u062A\u0628 \u0631\u064A\u0627\u0636\u064A \u0639\u0631\u0628\u064A \u0645\u0633\u062A\u0642\u0644. \u0627\u0633\u062A\u0639\u0645\u0644 \u062F\u0641\u062A\u0631 \u0627\u0644\u0648\u0642\u0627\u0626\u0639 \u0627\u0644\u0631\u0633\u0645\u064A \u0641\u0642\u0637 \u0648\u0644\u0627 \u062A\u062E\u062A\u0644\u0642 \u0648\u0627\u0642\u0639\u0629 \u0623\u0648 \u0627\u0633\u0645\u064B\u0627 \u0623\u0648 \u0631\u0642\u0645\u064B\u0627\u060C \u0648\u0644\u0627 \u062A\u0646\u0633\u062E \u0639\u0628\u0627\u0631\u0627\u062A \u0627\u0644\u0645\u0635\u062F\u0631.",
    user: `\u0627\u0644\u0645\u0648\u0636\u0648\u0639: ${topic.name}
\u0627\u0644\u0646\u0648\u0639: ${topic.type}

\u0627\u0643\u062A\u0628 \u0645\u0644\u0641\u064B\u0627 \u062A\u0627\u0631\u064A\u062E\u064A\u064B\u0627 \u0639\u0631\u0628\u064A\u064B\u0627 \u0623\u0635\u0644\u064A\u064B\u0627 \u0628\u0627\u0644\u0642\u062F\u0631 \u0627\u0644\u0630\u064A \u062A\u0633\u0645\u062D \u0628\u0647 \u0627\u0644\u0648\u0642\u0627\u0626\u0639\u060C \u0628\u0644\u0627 \u0647\u062F\u0641 \u0639\u062F\u062F\u064A \u0644\u0644\u0643\u0644\u0645\u0627\u062A \u0648\u0628\u0644\u0627 \u062D\u0634\u0648. \u0627\u0633\u062A\u0639\u0645\u0644 \u0639\u0646\u0648\u0627\u0646\u064A\u0646 ## \u0623\u0648 ### \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0648\u062E\u0645\u0633 \u0641\u0642\u0631\u0627\u062A \u0645\u0641\u064A\u062F\u0629\u060C \u0645\u0639 \u0645\u062F\u062E\u0644 \u0648\u062A\u0633\u0644\u0633\u0644 \u0648\u0642\u0631\u0627\u0621\u0629 \u062A\u062D\u0644\u064A\u0644\u064A\u0629 \u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u0627\u0644\u0648\u0642\u0627\u0626\u0639. \u0644\u0627 \u062A\u0643\u0631\u0631 \u0639\u0646\u0648\u0627\u0646\u064B\u0627 \u0623\u0648 \u0641\u0642\u0631\u0629 \u0623\u0648 \u0641\u0643\u0631\u0629 \u0628\u0635\u064A\u0627\u063A\u0629 \u0623\u062E\u0631\u0649\u060C \u0648\u0644\u0627 \u062A\u0636\u0641 \u0645\u062D\u0648\u0631\u064B\u0627 \u0625\u0630\u0627 \u0644\u0645 \u062A\u0643\u0641\u0650 \u0627\u0644\u0648\u0642\u0627\u0626\u0639 \u0644\u0647. \u0644\u0627 \u062A\u0636\u0639 \u0631\u0648\u0627\u0628\u0637 \u0623\u0648 HTML \u0623\u0648 \u0634\u0631\u062D\u064B\u0627 \u0644\u0644\u062A\u0639\u0644\u064A\u0645\u0627\u062A. \u0627\u0631\u0628\u0637 \u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0628\u0633\u064A\u0627\u0642\u0647\u0627 \u0627\u0644\u0632\u0645\u0646\u064A \u0648\u0644\u0627 \u062A\u0642\u062F\u0645 \u0627\u0644\u0642\u062F\u064A\u0645 \u0628\u0635\u064A\u063A\u0629 \u062D\u0627\u0644\u064A\u064B\u0627.

\u062F\u0641\u062A\u0631 \u0627\u0644\u0648\u0642\u0627\u0626\u0639 \u0645\u0646 \u0627\u0644\u0635\u0641\u062D\u0627\u062A \u0627\u0644\u0631\u0633\u0645\u064A\u0629:
${facts.packet}` + (feedback ? `

\u0631\u0641\u0636\u062A \u0627\u0644\u0645\u0633\u0648\u062F\u0629 \u0627\u0644\u0633\u0627\u0628\u0642\u0629 \u0644\u0647\u0630\u0627 \u0627\u0644\u0633\u0628\u0628: ${feedback}. \u0635\u062D\u062D \u0627\u0644\u0633\u0628\u0628 \u0648\u0623\u0631\u062C\u0639 \u0627\u0644\u0645\u0642\u0627\u0644 \u0641\u0642\u0637.` : "")
  };
}
async function buildDailyArticle(topic, options = {}) {
  const env = options.env || process.env;
  const official = await fetchOfficialSources(topic, options);
  const images = await selectOfficialImages(topic, official, options);
  const sanitize = createTextSanitizer(official.facts.raw);
  const generate = options.aiGenerate || generateAiText;
  const writer = options.generateText || ((prompt) => generate({ ...prompt, env }));
  let feedback = "", lastReason = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    let raw;
    try {
      raw = await writer({ ...dailyPrompt(topic, official.facts, feedback), topic, attempt });
    } catch (error) {
      error.historyAi = true;
      throw error;
    }
    const text = sanitize(cleanGeneratedDraft(raw));
    const check = validateDailyText(text, official.facts);
    if (check.ok) {
      const title = historyTitle(topic);
      const usedSources = new Set(official.factSources.map((source) => source.url));
      images.forEach((image) => usedSources.add(image.sourceUrl));
      const sources = official.fetched.filter((source) => usedSources.has(source.url)).map((source) => ({ title: source.title, url: source.url, publisher: source.publisher }));
      return {
        topic,
        title,
        description: `\u0645\u0644\u0641 \u062A\u0627\u0631\u064A\u062E\u064A \u0623\u0635\u0644\u064A \u0639\u0646 ${topic.name} \u0627\u0639\u062A\u0645\u0627\u062F\u064B\u0627 \u0639\u0644\u0649 \u0648\u0642\u0627\u0626\u0639 \u0648\u0635\u0648\u0631 \u0645\u0646 \u0645\u0635\u0627\u062F\u0631 \u0631\u0633\u0645\u064A\u0629.`.slice(0, 150),
        labels: ["\u0645\u0642\u0627\u0644\u0627\u062A", "KOROVA \u0623\u0635\u0644\u064A", "\u0643\u0631\u0629 \u0627\u0644\u0642\u062F\u0645", topic.name],
        words: check.words,
        images: images.map((image) => image.url),
        sources,
        sourceErrors: official.sourceErrors,
        html: buildArticleHtml({ topic, title, content: text, images, sources })
      };
    }
    lastReason = check.reason;
    feedback = check.reason;
  }
  throw new Error(`\u0631\u0641\u0636 \u0627\u0644\u0643\u0627\u062A\u0628 \u0628\u0639\u062F 3 \u0645\u062D\u0627\u0648\u0644\u0627\u062A: ${lastReason}`);
}
async function dailyBlogger(env, fetcher) {
  for (const name of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"]) {
    if (!env[name]) throw new Error(`\u0645\u062A\u063A\u064A\u0631 \u0646\u0627\u0642\u0635 \u0644\u0644\u0646\u0634\u0631: ${name}`);
  }
  const blogId = env.HISTORY_BLOG_ID || env.KH_NEWS_BLOG_ID || env.BLOG_ID;
  if (!blogId) throw new Error("HISTORY_BLOG_ID \u0646\u0627\u0642\u0635.");
  const token = await fetcher("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: env.GOOGLE_REFRESH_TOKEN, grant_type: "refresh_token" }).toString()
  });
  if (!token.access_token) throw new Error("Google OAuth \u0644\u0645 \u064A\u0631\u062C\u0639 access token.");
  const auth = { Authorization: `Bearer ${token.access_token}` };
  const base = `https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(blogId)}/posts`;
  return {
    async listPosts(withBodies = false) {
      const posts = [];
      const maxResults = withBodies ? 100 : 500, pageLimit = withBodies ? 3 : 10;
      for (const status of ["LIVE", "DRAFT"]) {
        let pageToken = "";
        for (let guard = 0; guard < pageLimit; guard++) {
          const data = await fetcher(`${base}?status=${status}&maxResults=${maxResults}&fetchBodies=${withBodies ? "true" : "false"}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`, { headers: auth });
          (data.items || []).forEach((post) => posts.push({ ...post, status }));
          pageToken = data.nextPageToken || "";
          if (!pageToken) break;
        }
      }
      return posts;
    },
    async publish(article, live, category) {
      const data = await fetcher(`${base}?isDraft=${live ? "false" : "true"}`, {
        method: "POST",
        retries: 0,
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "blogger#post", title: article.title, content: article.html, labels: [.../* @__PURE__ */ new Set([...article.labels || [], category])].slice(0, 8), searchDescription: article.description })
      });
      if (!data.id && !data.url) throw new Error("Blogger \u0644\u0645 \u064A\u0631\u062C\u0639 \u0645\u0639\u0631\u0641 \u0627\u0644\u0645\u0642\u0627\u0644 \u0623\u0648 \u0631\u0627\u0628\u0637\u0647.");
      return { ...data, url: data.url || `https://www.blogger.com/blog/post/edit/${encodeURIComponent(blogId)}/${encodeURIComponent(data.id)}` };
    },
    async update(postId, html) {
      const data = await fetcher(`${base}/${encodeURIComponent(postId)}`, {
        method: "PATCH",
        retries: 0,
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ content: html })
      });
      if (!data.id) throw new Error("Blogger \u0644\u0645 \u064A\u0624\u0643\u062F \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0645\u0642\u0627\u0644 \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u064A.");
      return data;
    }
  };
}
async function repairExistingHistoryPosts(posts, blogger, options = {}) {
  const limit = Math.max(1, Math.min(100, Number(options.limit || 24)));
  const repairs = [];
  for (const post of posts || []) {
    if (repairs.length >= limit) break;
    if (!post?.id || !post?.content || !historyHtmlNeedsRepair(post.content)) continue;
    try {
      const repaired = repairHistoryHtml(post.content);
      if (!repaired.changed) continue;
      if (typeof blogger?.update !== "function") throw new Error("\u0639\u0645\u064A\u0644 Blogger \u0644\u0627 \u064A\u062F\u0639\u0645 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0645\u0642\u0627\u0644\u0627\u062A.");
      await blogger.update(post.id, repaired.html);
      repairs.push({ id: post.id, title: post.title || repaired.topic, status: "repaired", words: repaired.words, images: 3 });
    } catch (error) {
      repairs.push({ id: post.id, title: post.title || "", status: "error", error: String(error?.message || error).slice(0, 300) });
    }
  }
  return repairs;
}
function dayKey(value) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
  const get = (type) => parts.find((x) => x.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function historyPostMeta(html) {
  const result = {};
  for (const match of String(html || "").matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    const property = tag.match(/\bitemprop\s*=\s*["']([^"']+)["']/i)?.[1];
    const content = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i)?.[1];
    if (property && content !== void 0 && (property === "name" || property === "identifier" || property === "keywords")) result[property] = content;
  }
  return result;
}
function throttled(fetcher, waitMs = 350) {
  let last = 0;
  return async (url, options) => {
    const wait = Math.max(0, last + waitMs - Date.now());
    if (wait) await sleep(wait);
    last = Date.now();
    return fetcher(url, options);
  };
}
function argumentValue(args, name) {
  const i = args.indexOf(name);
  if (i >= 0) return args[i + 1] || "";
  const found = args.find((x) => x.startsWith(name + "="));
  return found ? found.slice(name.length + 1) : "";
}
async function runDailyHistory(options = {}) {
  const env = options.env || process.env, publish = options.publish === true;
  const repairOnly = options.repairOnly === true;
  const fetcher = throttled(options.fetchJson || fetchJson, Number(env.HISTORY_HTTP_GAP_MS || 350));
  const requested = DAILY_CATEGORIES.slice(0, Math.max(1, Math.min(6, Number(options.count || 6))));
  const perCategory = Math.max(1, Number(env.HISTORY_DAILY_PER_CATEGORY || 4));
  const build = options.buildArticle || buildDailyArticle;
  const articles = [], errors = [];
  let blogger = null, categories = requested, alreadyPublished = 0, repairs = [];
  const usedTitles = /* @__PURE__ */ new Set(), usedNames = /* @__PURE__ */ new Set(), usedDiscoveryKeys = /* @__PURE__ */ new Set(), usedDiscoveryTerms = /* @__PURE__ */ new Set();
  const knownNames = new Set(ALL_TOPICS.flatMap((topic) => [topic.name, ...topic.aliases || []]).map(entityKey));
  const knownSources = new Set(Object.values(OFFICIAL_TOPIC_SOURCES).flat().map((source) => source.url));
  const knownTopics = ALL_TOPICS.map((topic) => ({ ...topic, officialSources: OFFICIAL_TOPIC_SOURCES[topic.name] || [] }));
  const discoveryCache = {};
  const discoveryEnabled = options.discovery !== false && String(env.HISTORY_DISCOVERY || "1") !== "0";
  const discover = options.discoverTopics || discoverOfficialTopics;
  if (publish) {
    blogger = options.blogger || await dailyBlogger(env, fetcher);
    const posts = await blogger.listPosts();
    const repairPosts = posts.some((post) => post?.content) ? posts : await blogger.listPosts(true);
    repairs = await repairExistingHistoryPosts(repairPosts, blogger, { limit: Number(env.HISTORY_REPAIR_LIMIT || 24) });
    if (repairOnly) {
      const repairErrors = repairs.filter((item) => item.status === "error");
      return {
        ok: repairErrors.length === 0,
        repairOnly: true,
        preview: false,
        repaired: repairs.filter((item) => item.status === "repaired").length,
        repairs,
        published: 0,
        count: 0,
        target: 0,
        dailyCompleted: 0,
        alreadyPublished: 0,
        articles: [],
        errors: repairErrors
      };
    }
    posts.forEach((post) => {
      if (post.title) usedTitles.add(entityKey(post.title));
    });
    repairPosts.forEach((post) => {
      const meta = historyPostMeta(post.content);
      if (meta.name) usedNames.add(entityKey(meta.name));
      if (meta.identifier) usedDiscoveryKeys.add(meta.identifier.replace(/\/$/, ""));
      if (meta.keywords) String(meta.keywords).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean).forEach((x) => usedDiscoveryTerms.add(x));
    });
    const categoryByTitle = /* @__PURE__ */ new Map();
    for (const topic of ALL_TOPICS) {
      for (const category of DAILY_CATEGORIES) {
        if (category.match(topic) && !categoryByTitle.has(entityKey(historyTitle(topic)))) {
          categoryByTitle.set(entityKey(historyTitle(topic)), category.label);
        }
      }
    }
    const today = dayKey(Date.now()), completed = /* @__PURE__ */ new Set();
    posts.filter((post) => post.status === "LIVE" && post.published && dayKey(post.published) === today).forEach((post) => {
      (post.labels || []).forEach((label) => completed.add(label));
      const mapped = categoryByTitle.get(entityKey(post.title || ""));
      if (mapped) completed.add(mapped);
    });
    categories = requested.filter((category) => !completed.has(category.label));
    alreadyPublished = requested.length - categories.length;
  }
  for (const category of categories) {
    let succeeded = false, attempts = 0, quotaError = null;
    const maxAttempts = perCategory * (discoveryEnabled ? 2 : 1);
    const registered = ALL_TOPICS.filter((topic) => category.match(topic) && OFFICIAL_TOPIC_SOURCES[topic.name]).sort((a, b) => {
      if (category.id !== "clubs") return 0;
      return (CLUB_PRIORITY.indexOf(a.name) < 0 ? 999 : CLUB_PRIORITY.indexOf(a.name)) - (CLUB_PRIORITY.indexOf(b.name) < 0 ? 999 : CLUB_PRIORITY.indexOf(b.name));
    });
    const attemptCandidates = async (candidates, attemptLimit) => {
      for (const topic of candidates) {
        if (succeeded || quotaError || attempts >= attemptLimit) break;
        if (!topic || !category.match(topic)) continue;
        const titleKey = entityKey(historyTitle(topic)), nameKey = entityKey(topic.name);
        const discoveryKey = String(topic.discoveryKey || "").replace(/\/$/, "");
        const discoveryTerms = (topic.discoveryAnchors || []).map((term) => String(term).toLowerCase()).filter((term) => term && !/^\d{4}$/.test(term));
        if (usedTitles.has(titleKey) || usedNames.has(nameKey) || discoveryKey && usedDiscoveryKeys.has(discoveryKey) || discoveryTerms.some((term) => usedDiscoveryTerms.has(term))) continue;
        attempts++;
        try {
          const article = await build(topic, { env, fetchJson: fetcher, fetchText: options.fetchText, verifyImage: options.verifyImage, generateText: options.generateText, aiGenerate: options.aiGenerate });
          const previewFile = `history-preview-${category.id}.html`;
          usedTitles.add(entityKey(article.title));
          usedNames.add(nameKey);
          if (discoveryKey) usedDiscoveryKeys.add(discoveryKey);
          (topic.discoveryAnchors || []).forEach((term) => usedDiscoveryTerms.add(String(term).toLowerCase()));
          const summary = { category: category.label, topic: topic.name, title: article.title, words: article.words, images: article.images.length, sources: article.sources?.length || 0, discovered: topic.discovered === true };
          if (!publish) {
            await (options.writeFile || fsWriteFile)(previewFile, article.html, "utf8");
            articles.push({ ...summary, file: previewFile });
          } else {
            let post;
            try {
              post = await blogger.publish(article, String(env.HISTORY_PUBLISH_LIVE || "1") === "1", category.label);
            } catch (error) {
              const publishError = new Error(`Blogger publish failed: ${String(error?.message || error)}`);
              publishError.name = "BloggerPublishError";
              throw publishError;
            }
            articles.push({ ...summary, url: post.url });
          }
          succeeded = true;
        } catch (error) {
          if (error?.name === "BloggerPublishError") throw error;
          const message = String(error?.message || error).slice(0, 300);
          errors.push({ category: category.label, topic: topic.name, error: message });
          if (error?.historyAi && /429|quota|rate\s*limit/i.test(message)) quotaError = error;
        }
      }
    };
    const stopForQuota = () => {
      if (!quotaError) return null;
      return { ok: false, retry: true, published: articles.length, count: articles.length, target: requested.length, dailyCompleted: alreadyPublished + articles.length, alreadyPublished, articles, errors, repairs, repaired: repairs.filter((item) => item.status === "repaired").length };
    };
    if (discoveryEnabled) {
      let discovered = [];
      try {
        discovered = await discover({
          category,
          cache: discoveryCache,
          excludeKeys: usedDiscoveryKeys,
          excludeNames: usedNames,
          excludeTerms: usedDiscoveryTerms,
          knownNames,
          knownSources,
          knownTopics,
          limit: Math.max(8, perCategory * 3),
          fetchText: options.discoveryFetchText,
          timeoutMs: Number(env.HISTORY_DISCOVERY_TIMEOUT_MS || 45e3)
        });
      } catch (error) {
        errors.push({ category: category.label, error: `DISCOVERY: ${String(error?.message || error).slice(0, 260)}` });
      }
      await attemptCandidates(Array.isArray(discovered) ? discovered : [], perCategory);
      const stopped2 = stopForQuota();
      if (stopped2) return stopped2;
    }
    if (!succeeded) await attemptCandidates(registered, maxAttempts);
    const stopped = stopForQuota();
    if (stopped) return stopped;
    if (!succeeded) errors.push({ category: category.label, error: "\u0644\u0645 \u064A\u0646\u062C\u062D \u0645\u0648\u0636\u0648\u0639 \u062C\u062F\u064A\u062F \u0641\u064A \u0647\u0630\u0627 \u0627\u0644\u0635\u0646\u0641." });
  }
  const repairFailed = repairs.some((item) => item.status === "error");
  return { ok: articles.length === categories.length && !repairFailed, preview: !publish, published: publish ? articles.length : 0, count: articles.length, target: requested.length, dailyCompleted: alreadyPublished + articles.length, alreadyPublished, articles, errors, repairs, repaired: repairs.filter((item) => item.status === "repaired").length };
}
async function main() {
  const args = process.argv.slice(2), repairOnly = args.includes("--repair-only");
  const publish = args.includes("--publish") || repairOnly;
  try {
    const result = await runDailyHistory({ publish, repairOnly, count: Number(argumentValue(args, "--count") || 6) });
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    console.error("KOROVA DAILY HISTORY ERROR:", String(error?.stack || error?.message || error));
    process.exitCode = 1;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
export {
  DAILY_CATEGORIES,
  OFFICIAL_TOPIC_SOURCES,
  buildDailyArticle,
  cleanGeneratedDraft,
  createTextSanitizer,
  fetchOfficialSources,
  fetchOfficialText,
  officialArticleImages,
  officialArticleText,
  officialImageKey,
  repairExistingHistoryPosts,
  runDailyHistory,
  selectOfficialImages,
  validateDailyText,
  verifyOfficialImage
};
