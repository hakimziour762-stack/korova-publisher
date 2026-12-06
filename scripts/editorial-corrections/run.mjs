import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const posts = JSON.parse(read('posts.json'));
export const hash = value => createHash('sha256').update(value.replace(/\r\n/g, '\n').trim()).digest('hex');
const sameLabels = (a, b) => JSON.stringify([...(a ?? [])].sort()) === JSON.stringify([...b].sort());
const unchangedUrl = (a, b) => {
  const u = new URL(a), v = new URL(b);
  return ['http:', 'https:'].includes(u.protocol) && u.hostname === v.hostname && u.pathname === v.pathname;
};
const ensure = (value, message) => { if (!value) throw new Error(message); };
const matches = (current, title, digest, labels) => current.title === title && typeof current.content === 'string' && hash(current.content) === digest && sameLabels(current.labels, labels);

export async function prepare(get, blogId) {
  const result = [];
  for (const spec of posts) {
    const content = read(`${spec.name}.html`);
    ensure(hash(content) === spec.afterHash, `${spec.name}: local HTML does not match reviewed version`);
    const current = await get(spec.id);
    ensure(current.id === spec.id && current.blog?.id === blogId && unchangedUrl(current.url, spec.url) && current.status === 'LIVE', `${spec.name}: unexpected blog, post, URL or status`);
    const done = matches(current, spec.title, spec.afterHash, spec.labels);
    ensure(done || matches(current, spec.beforeTitle, spec.beforeHash, spec.beforeLabels), `${spec.name}: Blogger content/title/labels differ from the audited snapshot; no posts written in this run`);
    const patch = {};
    if (current.title !== spec.title) patch.title = spec.title;
    if (hash(current.content) !== spec.afterHash) patch.content = content;
    if (!sameLabels(current.labels, spec.labels)) patch.labels = spec.labels;
    result.push({ spec, current, patch, done });
  }
  return result;
}

async function request(url, options, stage) {
  const res = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`${stage}: HTTP ${res.status}`);
  return res.json();
}

async function main() {
  const mode = process.argv[2];
  ensure(['preview', 'apply'].includes(mode), 'Expected preview or apply');
  // Fixed to the audited blog. Do not accept a blog ID from the workflow form.
  const blogId = '5853455550669758392';
  const form = {grant_type:'refresh_token', client_id:process.env.GOOGLE_CLIENT_ID, client_secret:process.env.GOOGLE_CLIENT_SECRET, refresh_token:process.env.GOOGLE_REFRESH_TOKEN};
  ensure(Object.values(form).every(Boolean), 'Missing pre-existing Google OAuth secrets');
  const token = await request('https://oauth2.googleapis.com/token', {method:'POST',body:new URLSearchParams(form)}, 'OAuth');
  ensure(typeof token.access_token === 'string' && token.access_token, 'No OAuth access token returned');
  const base = `https://www.googleapis.com/blogger/v3/blogs/${blogId}/posts/`;
  const headers = {Authorization:`Bearer ${token.access_token}`};
  const get = id => request(`${base}${id}?view=ADMIN&fetchBody=true`, {headers}, `Read ${id}`);
  const items = await prepare(get, blogId);
  mkdirSync('editorial-review', {recursive:true});
  for (const {spec,current,patch,done} of items) {
    const snapshot = {id:current.id,url:current.url,updated:current.updated,etag:current.etag,title:current.title,labels:current.labels,content:current.content};
    writeFileSync(`editorial-review/${spec.name}.before.json`, JSON.stringify(snapshot, null, 2));
    writeFileSync(`editorial-review/${spec.name}.after.html`, read(`${spec.name}.html`));
    console.log(`${done ? 'Already fixed' : 'Ready'}: ${spec.url} — ${spec.title} [${Object.keys(patch).join(', ')}]`);
  }
  if (mode === 'preview') return console.log('Preview only; 0 writes.');
  for (const {spec,current,patch,done} of items) {
    if (done) continue;
    const fresh = await get(spec.id);
    ensure(matches(fresh,spec.beforeTitle,spec.beforeHash,spec.beforeLabels) && fresh.updated === current.updated && fresh.status === 'LIVE' && unchangedUrl(fresh.url,spec.url), `${spec.name}: changed after preflight; stopped. Check preceding lines for edits already made.`);
    console.log(`Updating ${spec.url}`);
    await request(`${base}${spec.id}`, {method:'PATCH',headers:{...headers,'Content-Type':'application/json',...(fresh.etag ? {'If-Match':fresh.etag} : {})},body:JSON.stringify(patch)}, `Update ${spec.id}`);
    const saved = await get(spec.id);
    ensure(saved.id === spec.id && saved.published === current.published && saved.status === 'LIVE' && unchangedUrl(saved.url,spec.url) && matches(saved,spec.title,spec.afterHash,spec.labels), `${spec.name}: write sent; readback differs, stopped. Inspect this post before rerunning.`);
    console.log(`Verified via Blogger API: ${saved.url}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e => { console.error(e.message); process.exitCode = 1; });
