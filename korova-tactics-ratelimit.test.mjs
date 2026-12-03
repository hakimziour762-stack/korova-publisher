import test from 'node:test';
import assert from 'node:assert/strict';
import { postWithRetry } from './korova-tactics-publish.mjs';

// Minimal Response stand-in -------------------------------------------------
function res(status, body = {}, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: k => headers[String(k).toLowerCase()] ?? null },
    clone() { return res(status, body, headers); },
    async json() { return body; },
  };
}
const ok200 = () => res(200, { id: '1', url: 'https://x/1' });
const e429 = () => res(429, { error: { message: 'Resource has been exhausted (e.g. check quota).' } });
const e400 = () => res(400, { error: { message: 'Invalid value' } });

test('429 is retried and the publish eventually succeeds', async () => {
  let calls = 0;
  const waits = [];
  const fetchImpl = async () => (++calls < 3 ? e429() : ok200());
  const r = await postWithRetry('u', {}, fetchImpl, 'BLOGGER_PUBLISH_FAILED', 6,
    i => waits.push(i.waitMs));
  assert.equal(r.status, 200);
  assert.equal(calls, 3);                    // failed twice, then success
  assert.equal(waits.length, 2);
  assert.ok(waits[0] > 0 && waits[1] > waits[0], 'backoff must grow');
});

test('honours Retry-After header', async () => {
  let calls = 0;
  const waits = [];
  const fetchImpl = async () => (++calls === 1
    ? res(429, {}, { 'retry-after': '3' })
    : ok200());
  await postWithRetry('u', {}, fetchImpl, 'BLOGGER_PUBLISH_FAILED', 3, i => waits.push(i.waitMs));
  assert.equal(waits[0], 3000);
});

test('gives up after maxAttempts and keeps the original code', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return e429(); };
  await assert.rejects(
    postWithRetry('u', {}, fetchImpl, 'BLOGGER_PUBLISH_FAILED', 3),
    e => e.code === 'BLOGGER_PUBLISH_FAILED' && e.status === 429 && /429/.test(e.message),
  );
  assert.equal(calls, 3);
});

test('non-retryable errors are not retried', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return e400(); };
  await assert.rejects(
    postWithRetry('u', {}, fetchImpl, 'BLOGGER_PUBLISH_FAILED', 6),
    e => e.status === 400,
  );
  assert.equal(calls, 1);
});

test('an ambiguous 503 create is not re-sent', async () => {
  let calls = 0;
  await assert.rejects(postWithRetry('u', { method: 'POST' }, async () => { calls++; return res(503); }, 'BLOGGER_PUBLISH_FAILED'),
    {code:'BLOGGER_PUBLISH_FAILED',status:503});
  assert.equal(calls,1);
});
