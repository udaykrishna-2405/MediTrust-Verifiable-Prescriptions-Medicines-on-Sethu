/** Live Sethu client without the network: rate limit, bursts and read caches. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LiveSethuClient } from '../src/sethu/live';

function fakeSethu() {
  const calls: { method: string; path: string; at: number }[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const path = String(url).replace('http://sethu.test', '');
    calls.push({ method: init?.method ?? 'GET', path, at: Date.now() });
    await new Promise((r) => setTimeout(r, 20));
    const body = path.endsWith('/status') ? { status: 'active' } : path.startsWith('/v1/credentials?') ? [] : {};
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  return calls;
}

test('status and lists are cached; our own revoke clears them', async () => {
  const calls = fakeSethu();
  const s = new LiveSethuClient('http://sethu.test', 'k', 55);
  await s.getCredentialStatus('c1'); await s.getCredentialStatus('c1');
  await s.listCredentials('held', 'did:sethu:a'); await s.listCredentials('held', 'did:sethu:a');
  assert.equal(calls.length, 2, 'second reads come from the cache');
  await s.revokeCredential('c1');
  await s.getCredentialStatus('c1');
  await s.listCredentials('held', 'did:sethu:a');
  assert.equal(calls.filter((c) => c.path.endsWith('/status')).length, 2, 'status re-read after revoke');
  assert.equal(calls.filter((c) => c.path.startsWith('/v1/credentials?')).length, 2, 'list re-read after revoke');
});

test('a burst of 5 runs at once, then calls are spaced to stay under the limit', async () => {
  const calls = fakeSethu();
  const s = new LiveSethuClient('http://sethu.test', 'k', 55);
  const t0 = Date.now();
  await Promise.all(Array.from({ length: 5 }, (_, i) => s.getCredentialStatus(`b${i}`)));
  assert.ok(Date.now() - t0 < 500, `burst of 5 took ${Date.now() - t0} ms`);
  await Promise.all([s.getCredentialStatus('x1'), s.getCredentialStatus('x2')]);
  const gap = calls[6].at - calls[4].at;
  assert.ok(gap >= 2000, `after the burst, calls are spaced (~1.2 s each); 2 calls took ${gap} ms`);
});
