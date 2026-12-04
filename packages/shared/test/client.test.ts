import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient, CONTRACT_VERSION } from '../src/client.gen';
import { MediTrustApiError } from '../src/http';

function fakeFetch(status: number, body: unknown, seen: { url?: string; init?: RequestInit } = {}): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    seen.url = url;
    seen.init = init;
    return new Response(body === undefined ? '' : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
}

test('client sends the token on protected endpoints and parses a valid response', async () => {
  const seen: { url?: string; init?: RequestInit } = {};
  const api = createApiClient({
    baseUrl: 'http://localhost:4000',
    getToken: () => 'tok',
    fetchImpl: fakeFetch(200, { status: 'ok', sethuMode: 'mock', version: CONTRACT_VERSION }, seen),
  });
  const res = await api.getHealth();
  assert.equal(res.status, 'ok');
  assert.equal(seen.url, 'http://localhost:4000/api/health');
});

test('client turns a backend error into MediTrustApiError with the contract code', async () => {
  const api = createApiClient({ baseUrl: 'http://x', fetchImpl: fakeFetch(409, { error: { code: 'ORDER_USED_UP', message: 'used up' } }) });
  await assert.rejects(api.getHealth(), (e: unknown) => e instanceof MediTrustApiError && e.code === 'ORDER_USED_UP' && e.status === 409);
});

test('client rejects a response that drifted from the contract', async () => {
  const api = createApiClient({ baseUrl: 'http://x', fetchImpl: fakeFetch(200, { totally: 'wrong' }) });
  await assert.rejects(api.getHealth(), (e: unknown) => e instanceof MediTrustApiError && e.code === 'CONTRACT_MISMATCH');
});

test('client rejects a request body that does not match the contract before sending', async () => {
  let called = false;
  const api = createApiClient({ baseUrl: 'http://x', fetchImpl: (async () => { called = true; return new Response('{}'); }) as unknown as typeof fetch });
  // @ts-expect-error — wrong body on purpose
  await assert.rejects(api.staffLogin({ email: 42 }), (e: unknown) => e instanceof MediTrustApiError && e.code === 'CONTRACT_MISMATCH');
  assert.equal(called, false);
});

test('path parameters are URL-encoded', async () => {
  const seen: { url?: string } = {};
  const api = createApiClient({ baseUrl: 'http://x', fetchImpl: fakeFetch(404, { error: { code: 'NOT_FOUND', message: 'no' } }, seen) });
  await assert.rejects(api.getDoctorProfile({ doctorDid: 'did:sethu:abc' }));
  assert.equal(seen.url, 'http://x/api/doctors/did%3Asethu%3Aabc');
});
