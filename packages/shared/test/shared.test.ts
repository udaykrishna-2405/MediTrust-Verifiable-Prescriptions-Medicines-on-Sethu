import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTree, leafHash, proofFor, rootOf, serialFor, verifyProof } from '../src/merkle';
import { decodeQr, encodeQr, verifyWebUrl } from '../src/qr';
import { isDisclosureAllowed } from '../src/disclosure';

test('merkle proofs verify for every pack, including odd counts', async () => {
  for (const count of [1, 2, 7, 33]) {
    const serials = Array.from({ length: count }, (_, i) => serialFor('PX22', i + 1));
    const leaves = await Promise.all(serials.map((s) => leafHash('PX22', s)));
    const levels = await buildTree(leaves);
    const root = rootOf(levels);
    for (let i = 0; i < count; i++) {
      assert.equal(await verifyProof(leaves[i], proofFor(levels, i), root), true);
    }
    const fake = await leafHash('PX22', 'PX22-999999');
    assert.equal(await verifyProof(fake, proofFor(levels, 0), root), false);
  }
});

test('qr round trip, raw and URL forms', () => {
  const raw = encodeQr('req', { v: 1, rid: 'abc', api: 'http://localhost:4000/api' });
  assert.deepEqual(decodeQr(raw), { kind: 'req', payload: { v: 1, rid: 'abc', api: 'http://localhost:4000/api' } });
  const url = verifyWebUrl('https://verify.example', 'pack', { v: 1, s: 'PX22-000001', b: 'PX22', p: ['R:00'] });
  assert.equal(decodeQr(url).kind, 'pack');
});

test('disclosure map blocks diagnosis and employer items', () => {
  assert.equal(isDisclosureAllowed('dispense', ['drug_generic', 'patient_name']), true);
  assert.equal(isDisclosureAllowed('dispense', ['diagnosis']), false);
  assert.equal(isDisclosureAllowed('claim-employer', ['items']), false);
});
