import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTree, leafHash, proofFor, rootOf, serialFor, verifyProof } from '../src/merkle';
import { decodeQr, encodeQr, verifyWebUrl } from '../src/qr';
import { isDisclosureAllowed } from '../src/disclosure';
import { canonicalJson, challengeFromHash, rxContentHash, type RxHashInput } from '../src/rx-hash';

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

test('doctor identity and prescription QRs decode from their URLs', () => {
  const doc = verifyWebUrl('https://verify.example', 'doc', { v: 1, did: 'did:sethu:0123456789abcdef0123456789abcdef' });
  assert.deepEqual(decodeQr(doc), { kind: 'doc', payload: { v: 1, did: 'did:sethu:0123456789abcdef0123456789abcdef' } });
  const rx = verifyWebUrl('https://verify.example', 'rx', { v: 1, t: 'Qm9va2luZ1Rva2Vu' });
  assert.equal(decodeQr(rx).kind, 'rx');
  assert.equal(decodeQr(encodeQr('rx', { v: 1, t: 'abc' })).kind, 'rx');
});

const rxInput = (): RxHashInput => ({
  issuerDid: 'did:sethu:hospital',
  holderDid: 'did:sethu:patient',
  prescriberDid: 'did:sethu:doctor',
  issuedAt: '2026-12-05T04:30:00Z',
  salt: 'a'.repeat(64),
  claims: {
    rx_id: '11111111-1111-4111-8111-111111111111',
    hospital_name: 'City Hospital',
    prescriber_name: 'Dr A',
    prescriber_reg_no: 'TNMC-12345',
    prescriber_did: 'did:sethu:doctor',
    drug_generic: 'Paracetamol',
    strength: '250 mg/5 ml',
    form: 'syrup',
    dosage: '5 ml every 6 h',
    quantity_total: '1',
    max_per_fill: '1',
    schedule: 'OTC',
    patient_name: 'Asha',
    age_band: '0-5',
    weight_kg: '14',
    diagnosis: 'Fever',
    issued_at: '2026-12-05T04:30:00Z',
  },
});

test('rx content hash is stable, key-order independent and changes with any field or the salt', async () => {
  const a = await rxContentHash(rxInput());
  assert.match(a, /^[0-9a-f]{64}$/);
  const reordered = rxInput();
  reordered.claims = Object.fromEntries(Object.entries(reordered.claims).reverse()) as RxHashInput['claims'];
  assert.equal(await rxContentHash(reordered), a);
  const changed = rxInput();
  changed.claims.dosage = '10 ml every 6 h';
  assert.notEqual(await rxContentHash(changed), a);
  const salted = rxInput();
  salted.salt = 'b'.repeat(64);
  assert.notEqual(await rxContentHash(salted), a);
  assert.equal(challengeFromHash(a).length, 32);
  assert.equal(canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }] }), '{"a":[2,{"c":4,"d":3}],"b":1}');
});

test('rx content hash rejects a prescriber DID that differs from the claim', async () => {
  const bad = rxInput();
  bad.prescriberDid = 'did:sethu:someone-else';
  await assert.rejects(() => rxContentHash(bad));
});

test('disclosure map blocks diagnosis and employer items', () => {
  assert.equal(isDisclosureAllowed('dispense', ['drug_generic', 'patient_name']), true);
  assert.equal(isDisclosureAllowed('dispense', ['diagnosis']), false);
  assert.equal(isDisclosureAllowed('dispense', ['pdf_cid']), false);
  assert.equal(isDisclosureAllowed('dispense', ['content_salt']), false);
  assert.equal(isDisclosureAllowed('doctor-licence', ['registration_date']), false);
  assert.equal(isDisclosureAllowed('doctor-licence', ['photo_cid', 'qualification']), true);
});
