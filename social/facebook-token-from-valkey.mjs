import { appendFileSync } from 'node:fs';

function required(name) {
  const value = String(process.env[name] || '').trim();
  if (!value) throw new Error(name + ' is required');
  return value;
}

function cloudflareBase() {
  return String(process.env.CLOUDFLARE_API_BASE || 'https://api.cloudflare.com/client/v4').replace(/\/+$/, '');
}

async function cloudflareError(response) {
  const data = await response.json().catch(() => ({}));
  const detail = data?.errors?.[0]?.message || data?.error?.message || ('HTTP ' + response.status);
  return new Error('Cloudflare API: ' + String(detail).slice(0, 180));
}

async function findCurrentPageToken() {
  const accountId = required('CLOUDFLARE_ACCOUNT_ID');
  const apiToken = required('CLOUDFLARE_KV_API_TOKEN');
  const pageId = required('FB_PAGE_ID');
  const base = cloudflareBase();
  const headers = { Authorization: 'Bearer ' + apiToken, Accept: 'application/json' };
  const accountPath = '/accounts/' + encodeURIComponent(accountId);
  const listResponse = await fetch(base + accountPath + '/storage/kv/namespaces?per_page=100', {
    headers, signal: AbortSignal.timeout(20000)
  });
  if (!listResponse.ok) throw await cloudflareError(listResponse);
  const listing = await listResponse.json();
  if (!listing.success || !Array.isArray(listing.result)) {
    throw new Error('Cloudflare API returned no KV namespace list');
  }
  for (const namespace of listing.result) {
    if (!namespace?.id) continue;
    const response = await fetch(base + accountPath + '/storage/kv/namespaces/' + encodeURIComponent(namespace.id) +
      '/values/facebook:page_token', { headers, signal: AbortSignal.timeout(20000) });
    if (response.status === 404) continue;
    if (!response.ok) throw await cloudflareError(response);
    const raw = await response.text();
    let record;
    try { record = JSON.parse(raw); }
    catch { continue; }
    const token = String(record?.token || '').trim();
    if (!token || /[\r\n]/.test(token)) continue;
    if (record.page_id && String(record.page_id) !== pageId) continue;
    return { token, pageId };
  }
  throw new Error('facebook:page_token was not found in any Cloudflare KV namespace');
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
  const { token, pageId } = await findCurrentPageToken();
  console.log('::add-mask::' + token);
  const pageName = await validateWithMeta(token, pageId);
  const envFile = required('GITHUB_ENV');
  appendFileSync(envFile, '\nFB_PAGE_ACCESS_TOKEN=' + token + '\n', 'utf8');
  console.log('Current Facebook page token loaded from the existing Cloudflare KV storage and validated for "' + pageName + '". The value is hidden.');
} catch (error) {
  console.error('FACEBOOK TOKEN LOAD FAILED: ' + String(error?.message || error));
  process.exitCode = 1;
}
