/* tactics-compat.mjs — طبقة توافق Apps Script ↔ Node لمحرك التحليل التكتيكي
   UrlFetchApp / Utilities / Logger / PropertiesService / CacheService / ScriptApp / Session
   كل العمليات المتزامنة تمر عبر kt-bridge.mjs كعملية فرعية (fetch/token/valkey). */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BRIDGE = path.join(HERE, 'kt-bridge.mjs');
const STATE_FILE = process.env.KT_STATE_FILE || '/tmp/kt-state.json';

let mem = {};
try { mem = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) || {}; } catch { mem = {}; }
function persist() { try { fs.writeFileSync(STATE_FILE, JSON.stringify(mem)); } catch {} }

function bridge(args, stdin) {
  return execFileSync(process.execPath, [BRIDGE, ...args], {
    input: stdin == null ? '' : String(stdin),
    encoding: 'utf8',
    timeout: Number(process.env.KT_BRIDGE_TIMEOUT || 90000),
    maxBuffer: 64 * 1024 * 1024
  });
}

export const Logger = { log: (...a) => console.log('[KT]', ...a) };

export const Session = { getEffectiveUser: () => ({ getEmail: () => 'korova@render.local' }) };

export const ScriptApp = {
  getOAuthToken() { return bridge(['token']).trim(); },
  newTrigger() { throw new Error('triggers غير مدعومة — الكرون ديال Render هو المحفز'); },
  getAuthorizationInfo() { return { getAuthorizationUrl: () => '' }; },
  getProjectKey() { return 'render-tactics'; }
};

const props = {
  getProperty(k) {
    const key = String(k);
    if (process.env[key] != null && process.env[key] !== '') return process.env[key];
    if (mem[key] != null) return mem[key];
    try {
      const v = bridge(['kvget', 'kt:prop:' + key]);
      if (v) { mem[key] = v; persist(); return v; }
    } catch {}
    return null;
  },
  setProperty(k, v) {
    const key = String(k), val = String(v == null ? '' : v);
    mem[key] = val; persist();
    try { bridge(['kvset', 'kt:prop:' + key], val); } catch {}
  },
  deleteProperty(k) {
    delete mem[String(k)]; persist();
    try { bridge(['kvdel', 'kt:prop:' + String(k)]); } catch {}
  }
};
export const PropertiesService = { getScriptProperties: () => props, getUserProperties: () => props };

const cacheStore = new Map();
const scriptCache = {
  get(k) { const e = cacheStore.get(String(k)); if (!e) return null; if (e.exp < Date.now()) { cacheStore.delete(String(k)); return null; } return e.v; },
  put(k, v, ttl) { cacheStore.set(String(k), { v: String(v), exp: Date.now() + (Number(ttl) || 600) * 1000 }); },
  remove(k) { cacheStore.delete(String(k)); }
};
export const CacheService = { getScriptCache: () => scriptCache, getUserCache: () => scriptCache };

export const UrlFetchApp = {
  fetch(url, opts) {
    const o = opts || {};
    const u = String(url);
    /* بوابة التجربة: ما نلمسوش Blogger الحقيقي إلا KT_TACTICS_DRY != 1 */
    if (process.env.KT_TACTICS_DRY === '1' && u.indexOf('blogger.googleapis.com') >= 0 && String(o.method || 'get').toLowerCase() !== 'get') {
      console.log('[KT][DRY] تخطّي نشر Blogger:', u.slice(0, 120));
      const fake = JSON.stringify({ kind: 'blogger#post', id: 'dry-' + Date.now(), url: 'https://dry.local/post', title: '(dry)', content: '<p>dry run</p>' });
      return mkResp(200, fake, {});
    }
    try {
      const raw = bridge(['fetch'], JSON.stringify({ url: u, opts: o }));
      const r = JSON.parse(raw);
      if (!r.code && !o.muteHttpExceptions) throw new Error('fetch failed: ' + String(r.text).slice(0, 200));
      return mkResp(r.code, r.text, r.headers || {});
    } catch (e) {
      if (o.muteHttpExceptions) return mkResp(0, String((e && e.message) || e), {});
      throw e;
    }
  }
};
function mkResp(code, text, headers) {
  return {
    getResponseCode: () => Number(code || 0),
    getContentText: () => String(text == null ? '' : text),
    getHeaders: () => headers,
    getAllHeaders: () => headers
  };
}

export const Utilities = {
  DigestAlgorithm: { MD5: 'MD5', SHA_1: 'SHA-1', SHA_256: 'SHA-256', SHA_384: 'SHA-384', SHA_512: 'SHA-512' },
  Charset: { UTF_8: 'UTF-8', US_ASCII: 'ASCII' },
  base64Encode(x) { const b = typeof x === 'string' ? Buffer.from(x, 'utf8') : Buffer.from(Array.isArray(x) ? x : [x]); return b.toString('base64'); },
  base64EncodeWebSafe(x) { return Utilities.base64Encode(x).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  base64Decode(s) { return Array.from(Buffer.from(String(s), 'base64')); },
  computeDigest(alg, input) {
    const a = String(alg).toLowerCase();
    const h = crypto.createHash(a === 'sha-1' ? 'sha1' : a);
    h.update(typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input));
    return Array.from(h.digest());
  },
  formatDate(d, tz, pat) {
    try {
      const dt = d instanceof Date ? d : new Date(d);
      const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz || 'GMT', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
      });
      const p = fmt.formatToParts(dt);
      const g = t => (p.find(x => x.type === t) || {}).value || '';
      /* «24» يتبدّل لـ00 في الساعة فقط. التصحيح العام كان يحوّل يوم 24
         من كل شهر إلى 00، فالعداء يطلب date=YYYY-MM-00 وما يجيب والو. */
      const hour = g('hour') === '24' ? '00' : g('hour');
      return String(pat)
        .replace(/yyyy/g, g('year')).replace(/yy/g, g('year').slice(2))
        .replace(/MM/g, g('month')).replace(/dd/g, g('day'))
        .replace(/HH/g, hour).replace(/mm/g, g('minute')).replace(/ss/g, g('second'));
    } catch {
      return new Date(d).toISOString().slice(0, 10);
    }
  },
  newUuid() { return crypto.randomUUID(); },
  sleep(ms) { const until = Date.now() + Number(ms || 0); while (Date.now() < until) { /* busy wait — العملية فرعية مخصصة */ } },
  getUuid() { return crypto.randomUUID(); }
};
