import { appendFileSync } from 'node:fs';
import { createClient } from 'redis';

function required(name) {
  const value = String(process.env[name] || '').trim();
  if (!value) throw new Error(name + ' is required');
  return value;
}

async function readCurrentPageToken() {
  const url = required('VALKEY_URL');
  const pageId = required('FB_PAGE_ID');
  const prefix = String(process.env.VALKEY_PREFIX || 'kv:').trim() || 'kv:';
  const client = createClient({
    url,
    database: 0,
    socket: { connectTimeout: 15000, reconnectStrategy: false }
  });
  client.on('error', () => {});
  let raw;
  try {
    await client.connect();
    raw = await client.get(prefix + 'facebook:page_token');
    if (!raw) {
      let scanned = 0;
      for await (const key of client.scanIterator({ MATCH: '*facebook:page_token', COUNT: 100 })) {
        if (++scanned > 50) break;
        const candidate = await client.get(key);
        if (!candidate) continue;
        try {
          const record = JSON.parse(candidate);
          if (record?.token && (!record.page_id || String(record.page_id) === pageId)) {
            raw = candidate;
            break;
          }
        } catch {}
      }
    }
  } finally {
    if (client.isOpen) await client.quit().catch(() => {});
  }
  if (!raw) throw new Error('facebook:page_token was not found under the configured prefix or any other Valkey prefix');
  let record;
  try { record = JSON.parse(raw); }
  catch { throw new Error('facebook:page_token is not valid JSON in the existing Valkey storage'); }
  const token = String(record?.token || '').trim();
  if (!token || /[\r\n]/.test(token)) throw new Error('The stored Facebook page token is empty or malformed');
  if (record.page_id && String(record.page_id) !== pageId) {
    throw new Error('The stored Facebook token belongs to a different page');
  }
  return { token, pageId };
}

async function validateWithMeta(token, pageId) {
  const base = String(process.env.FACEBOOK_GRAPH_BASE || 'https://graph.facebook.com').replace(/\/+$/, '');
  const version = String(process.env.FB_API_VERSION || 'v26.0').trim();
  const response = await fetch(base + '/' + version + '/' + encodeURIComponent(pageId) + '?fields=id,name', {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    signal: AbortSignal.timeout(20000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error || String(data.id || '') !== pageId) {
    throw new Error('Meta rejected the current page token: ' + String(data.error?.message || ('HTTP ' + response.status)).slice(0, 180));
  }
  return String(data.name || data.id);
}

try {
  const { token, pageId } = await readCurrentPageToken();
  console.log('::add-mask::' + token);
  const pageName = await validateWithMeta(token, pageId);
  const envFile = required('GITHUB_ENV');
  appendFileSync(envFile, '\nFB_PAGE_ACCESS_TOKEN=' + token + '\n', 'utf8');
  console.log('Current Facebook page token loaded from the existing Valkey storage and validated for "' + pageName + '". The value is hidden.');
} catch (error) {
  console.error('FACEBOOK TOKEN LOAD FAILED: ' + String(error?.message || error));
  process.exitCode = 1;
}
