import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTree, leafHash, proofFor, rootOf, serialFor, verifyProof } from '../src/merkle';
import { decodeQr, encodeQr, verifyWebUrl } from '../src/qr';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DISCLOSURE, PURPOSES, isDisclosureAllowed } from '../src/disclosure';
import { canonicalJson, orderContentHash, type OrderHashInput } from '../src/order-hash';
import { REVOCATION_REASONS, SCHEMA_IDS, SUSPENSION_REASONS } from '../src/credentials';
import { PurposeSchema } from '../src/api';
import { followPageHost } from '../src/lan';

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

test('doctor identity and order QRs decode from their URLs', () => {
  const doc = verifyWebUrl('https://verify.example', 'doc', { v: 1, did: 'did:sethu:0123456789abcdef0123456789abcdef' });
  assert.deepEqual(decodeQr(doc), { kind: 'doc', payload: { v: 1, did: 'did:sethu:0123456789abcdef0123456789abcdef' } });
  const ord = verifyWebUrl('https://verify.example', 'ord', { v: 1, t: 'Qm9va2luZ1Rva2Vu' });
  assert.ok(ord.includes('/o/'));
  assert.equal(decodeQr(ord).kind, 'ord');
  assert.equal(decodeQr(encodeQr('ord', { v: 1, t: 'abc' })).kind, 'ord');
});

const orderInput = (): OrderHashInput => ({
  issuerDid: 'did:sethu:doctor-a',
  holderDid: 'did:sethu:patient',
  issuedAt: '2026-12-05T04:30:00Z',
  salt: 'a'.repeat(64),
  claims: {
    order_id: '11111111-1111-4111-8111-111111111111',
    order_type: 'medicine',
    prescriber_name: 'Dr A',
    prescriber_reg_no: 'TNMC-12345',
    issued_at: '2026-12-05T04:30:00Z',
    patient_name: 'Asha',
    age_band: '0-5',
    weight_kg: 14,
    diagnosis: 'Fever',
    drug_generic: 'Paracetamol',
    strength: '250 mg/5 ml',
    form: 'syrup',
    dosage: '5 ml every 6 h',
    quantity_total: 10,
    max_per_fill: 5,
    schedule: 'OTC',
  },
});

test('order content hash is stable, key-order independent and changes with any field or the salt', async () => {
  const a = await orderContentHash(orderInput());
  assert.match(a, /^[0-9a-f]{64}$/);
  const reordered = orderInput();
  reordered.claims = Object.fromEntries(Object.entries(reordered.claims).reverse()) as OrderHashInput['claims'];
  assert.equal(await orderContentHash(reordered), a);
  const changed = orderInput();
  changed.claims.quantity_total = 11;
  assert.notEqual(await orderContentHash(changed), a);
  const salted = orderInput();
  salted.salt = 'b'.repeat(64);
  assert.notEqual(await orderContentHash(salted), a);
  assert.equal(canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }] }), '{"a":[2,{"c":4,"d":3}],"b":1}');
});

test('order content hash depends on the issuing doctor DID and rejects a mismatched issued_at', async () => {
  const other = orderInput();
  other.issuerDid = 'did:sethu:someone-else';
  assert.notEqual(await orderContentHash(other), await orderContentHash(orderInput()));
  const bad = orderInput();
  bad.issuedAt = '2026-12-05T05:00:00Z';
  await assert.rejects(() => orderContentHash(bad));
});

test('disclosure map keeps the diagnosis home and gives each verifier only its fields', () => {
  assert.equal(isDisclosureAllowed('dispense', ['drug_generic', 'patient_name']), true);
  assert.equal(isDisclosureAllowed('dispense', ['diagnosis']), false);
  assert.equal(isDisclosureAllowed('dispense', ['content_salt']), false);
  assert.equal(isDisclosureAllowed('run-test', ['tests', 'age_band']), true);
  assert.equal(isDisclosureAllowed('run-test', ['drug_generic']), false);
  assert.equal(isDisclosureAllowed('claim-employer', ['total_amount']), true);
  assert.equal(isDisclosureAllowed('claim-employer', ['result_summary']), false);
  assert.equal(isDisclosureAllowed('claim-insurer', ['batch_nos']), false);
  assert.equal(isDisclosureAllowed('doctor-licence', ['photo_ref', 'qualification']), true);
});

test('LAN host replaces localhost in dev URLs and leaves deployed URLs alone', () => {
  assert.equal(followPageHost('http://localhost:5102', '10.42.81.232'), 'http://10.42.81.232:5102');
  assert.equal(followPageHost('http://localhost:4000', '10.42.81.232'), 'http://10.42.81.232:4000');
  assert.equal(followPageHost('http://127.0.0.1:5101', '10.42.81.232'), 'http://10.42.81.232:5101');
  assert.equal(followPageHost('http://localhost:5105', 'localhost'), 'http://localhost:5105');
  assert.equal(followPageHost('https://vault.example', '10.42.81.232'), 'https://vault.example');
});

test('contract, zod mirror, disclosure map and JSON schemas agree', () => {
  assert.deepEqual([...PurposeSchema.options], [...PURPOSES]);
  const dir = join(dirname(fileURLToPath(import.meta.url)), '../../../schemas');
  const registry = JSON.parse(readFileSync(join(dir, 'registry.json'), 'utf8'));
  for (const id of Object.values(SCHEMA_IDS)) {
    const entry = registry.schemas.find((s: { schemaId: string }) => s.schemaId === id);
    assert.ok(entry, `${id} missing from registry.json`);
    const file = JSON.parse(readFileSync(join(dir, entry.file), 'utf8'));
    const props = Object.keys(file.properties);
    for (const c of Array.isArray(entry.disclosable) ? entry.disclosable : []) assert.ok(props.includes(c), `${id}: ${c}`);
    assert.deepEqual([...entry.revokeReasons], [...REVOCATION_REASONS[id]]);
    assert.deepEqual([...entry.suspendReasons], [...SUSPENSION_REASONS[id]]);
  }
  for (const rule of Object.values(DISCLOSURE)) {
    const entry = registry.schemas.find((s: { schemaId: string }) => s.schemaId === rule.schemaId);
    for (const c of rule.disclose) assert.ok(entry.disclosable.includes(c), `${rule.schemaId}: ${c} is not disclosable`);
  }
});
