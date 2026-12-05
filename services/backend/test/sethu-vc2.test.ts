/** Live Sethu issues SD-JWT in the W3C VC 2.0 layout. Shape copied from a real credential (values made up). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { b64uJson, decodeCredential } from '../src/sethu/sdjwt';

test('decodes a live-Sethu VC 2.0 SD-JWT', () => {
  const header = { alg: 'EdDSA', kid: 'did:sethu:2016f17c210d5c263ec639a0bf4c6c6f#key-1', typ: 'vc+sd-jwt' };
  const disc = b64uJson(['salt1', 'blood_group', 'O+']);
  const payload = {
    '@context': ['https://www.w3.org/ns/credentials/v2'], _sd_alg: 'sha-256', cnf: { jwk: { crv: 'Ed25519', kty: 'OKP', x: 'abc' } },
    credentialSchema: { id: 'https://sethu.example/schemas/sudophish-healthid-v1', type: 'JsonSchema' },
    credentialStatus: [{ id: 'https://sethu.example/status/sl-1#1', type: 'BitstringStatusListEntry', statusPurpose: 'revocation', statusListIndex: '1', statusListCredential: 'https://sethu.example/status/sl-1' }],
    credentialSubject: { _sd: ['x'], health_id: 'MT-HID-1', holder_name: 'Test Patient', id: 'did:sethu:eeab87f397f686aa3b1580dfde82f83d', register_source: 'TEST' },
    id: 'urn:uuid:8a674c46-d285-469b-9657-be00b715bd1e', issuer: 'did:sethu:2016f17c210d5c263ec639a0bf4c6c6f',
    type: ['VerifiableCredential', 'HealthIdCredential'], validFrom: '2026-12-05T05:22:52Z',
  };
  const d = decodeCredential(`${b64uJson(header)}.${b64uJson(payload)}.sig~${disc}~`);
  assert.equal(d.schemaId, 'sudophish-healthid-v1');
  assert.equal(d.issuer, 'did:sethu:2016f17c210d5c263ec639a0bf4c6c6f');
  assert.equal(d.holder, 'did:sethu:eeab87f397f686aa3b1580dfde82f83d');
  assert.equal(d.credentialId, 'urn:uuid:8a674c46-d285-469b-9657-be00b715bd1e');
  assert.equal(d.issuedAt, '2026-12-05T05:22:52.000Z');
  assert.deepEqual(d.claims, { health_id: 'MT-HID-1', holder_name: 'Test Patient', register_source: 'TEST', blood_group: 'O+' });
});

import { parseAssetHistory } from '../src/sethu/live';

test('reads live Sethu asset history (event.body.event_type + payload)', () => {
  const reply = { events: [{ event: { body: { created_at: 1796449156158, event_type: 'AssetCreated', issuer_id: 'did:sethu:04184f587994111e8e271d0877233296', namespace: 'sethu-poc',
    payload: { AssetCreated: { asset_id: 'sudophish-batch-12345', creator_id: 'did:sethu:04184f587994111e8e271d0877233296', initial_owner_id: 'did:sethu:04184f587994111e8e271d0877233296' } }, subject_id: 'sudophish-batch-12345', version: '2' } },
    event_hash: '0x3b634bb291683fb157202ba1344d00b1cc6b6a2486f4445599b5339476cbd4f3', status: 'executed' }] };
  const [e] = parseAssetHistory(reply);
  assert.equal(e.event, 'created');
  assert.equal(e.to_did, 'did:sethu:04184f587994111e8e271d0877233296');
  assert.equal(e.at, new Date(1796449156158).toISOString());
  assert.equal(e.tx, '0x3b634bb291683fb157202ba1344d00b1cc6b6a2486f4445599b5339476cbd4f3');
  const [t] = parseAssetHistory({ events: [{ event: { body: { created_at: 1796449156158, event_type: 'AssetTransferred', issuer_id: 'did:sethu:a1', payload: { AssetTransferred: { asset_id: 'x', new_owner_id: 'did:sethu:b2' } } } }, event_hash: '0x1' }] });
  assert.deepEqual([t.event, t.to_did, t.from_did], ['transferred', 'did:sethu:b2', 'did:sethu:a1']);
});
