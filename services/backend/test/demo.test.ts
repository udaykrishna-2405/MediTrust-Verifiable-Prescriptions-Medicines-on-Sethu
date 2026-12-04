/**
 * End-to-end test of every MediTrust flow and attack, through the generated API client (so every
 * response is also checked against the contract), on MOCK Sethu and a throwaway database.
 * Never runs against the live sandbox. DATABASE_URL_TEST overrides the database.
 */
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST ?? 'postgres://meditrust:meditrust@localhost:5432/meditrust_test';
process.env.SETHU_MOCK = 'true';
// The test wipes its database: never let it touch a hosted one (Supabase holds the real demo data).
if (/supabase\.(co|com)/.test(process.env.DATABASE_URL)) throw new Error('DATABASE_URL_TEST points at Supabase — use a local or throwaway Postgres for tests');

import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createDecipheriv, createHash } from 'node:crypto';
import { createApiClient, decodeQr, MediTrustApiError, DISCLOSURE, type ApiClient, type OrdPayload } from '@meditrust/shared';
import { SoftPasskey } from './softauth';

let base = '';
let close: () => Promise<void>;
const fixtures = { pw: 'Demo@12345' };

before(async () => {
  const { seed } = await import('../src/seed');
  await seed({ reset: true, quiet: true });
  const { createApp } = await import('../src/app');
  const server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const { pool } = await import('../src/db');
  close = async () => { await new Promise((r) => server.close(r)); await pool.end(); };
});
after(async () => { await close?.(); });

interface Actor { api: ApiClient; did: string; passkey: SoftPasskey; token: string }

let drBPasskey: SoftPasskey | undefined;

async function signIn(email: string, mode: 'register' | 'skip' = 'register', origin = 'http://localhost:5101', existing?: SoftPasskey): Promise<Actor> {
  let token = '';
  const api = createApiClient({ baseUrl: base, getToken: () => token });
  const passkey = existing ?? new SoftPasskey(origin);
  const r = await api.login({ email, password: fixtures.pw });
  let done;
  if (r.next === 'register_passkey') {
    done = mode === 'skip' && !r.passkeyRequired
      ? await api.skipPasskey({ pendingToken: r.pendingToken! })
      : await api.registerPasskey({ pendingToken: r.pendingToken!, attestation: passkey.register(r.webauthnOptions as { challenge: string }) });
  } else {
    done = await api.verifyPasskey({ pendingToken: r.pendingToken!, assertion: passkey.assert((r.webauthnOptions as { challenge: string }).challenge) });
  }
  assert.equal(done.next, 'done');
  token = done.token!;
  return { api, did: done.user.did!, passkey, token };
}

const code = async (p: Promise<unknown>): Promise<string> => {
  try { await p; return 'OK'; } catch (e) { return e instanceof MediTrustApiError ? String(e.code) : String(e); }
};

/** Verifier asks, patient answers from the inbox with exactly the purpose's fields. */
async function share(verifier: Actor, patient: Actor, body: Parameters<ApiClient['createPresentationRequest']>[0], disclose?: string[], credentialId?: string) {
  const req = await verifier.api.createPresentationRequest(body);
  const inbox = await patient.api.getVaultRequests();
  const item = inbox.find((i) => i.requestId === req.requestId);
  assert.ok(item, 'request reached the vault inbox');
  const r = await patient.api.respondPresentationRequest({ requestId: req.requestId }, { credentialId: credentialId ?? item!.credentialId!, disclose: disclose ?? [...DISCLOSURE[body.purpose].disclose] });
  const full = await verifier.api.getPresentationRequest({ requestId: req.requestId });
  return { requestId: req.requestId, status: r.status, errorCode: r.errorCode, result: full.result };
}

test('full MediTrust journey with attacks', async (t) => {
  const reg = await signIn('regulator@demo.meditrust');
  const drA = await signIn('dr.a@demo.meditrust');
  const asha = await signIn('asha@demo.meditrust', 'skip', 'http://localhost:5102');
  const pharmX = await signIn('counter@pharmacyx.demo', 'skip', 'http://localhost:5103');
  const pharmY = await signIn('counter@pharmacyy.demo', 'skip', 'http://localhost:5103');
  const lab = await signIn('desk@apexdiag.demo', 'skip', 'http://localhost:5106');
  const maker = await signIn('qa@pharmaco.demo', 'skip', 'http://localhost:5104');

  await t.test('every role may skip the passkey; a doctor must add one (from Profile) before signing', async () => {
    let token = '';
    const api = createApiClient({ baseUrl: base, getToken: () => token });
    const r = await api.login({ email: 'dr.b@demo.meditrust', password: fixtures.pw });
    assert.equal(r.next, 'register_passkey');
    assert.equal(r.passkeyRequired, true);
    const s1 = await api.skipPasskey({ pendingToken: r.pendingToken! });
    assert.equal(s1.next, 'done'); token = s1.token!;
    assert.equal(s1.user.hasPasskey, false);
    const regSkip = await api.login({ email: 'regulator@demo.meditrust', password: fixtures.pw });
    assert.equal(regSkip.next, 'verify_passkey'); // already has one from sign-in above, so no skip offered
    // ordering without a passkey is refused before anything is drafted
    assert.equal(await code(api.createOrderDraft({ patientDid: asha.did, identityRequestId: '00000000-0000-4000-8000-000000000000', orderType: 'test', patient: { name: 'x', ageBand: '18-59' }, test: { tests: ['CBC'] } })), 'PASSKEY_SETUP_REQUIRED');
    // Profile: add a passkey while signed in
    const pk = new SoftPasskey('http://localhost:5101');
    const setup = await api.startPasskeySetup();
    const me = await api.addPasskey({ pendingToken: setup.pendingToken, attestation: pk.register(setup.webauthnOptions as { challenge: string }) });
    assert.equal(me.hasPasskey, true);
    assert.equal(await code(api.addPasskey({ pendingToken: setup.pendingToken, attestation: pk.register(setup.webauthnOptions as { challenge: string }) })), 'PENDING_SESSION_EXPIRED');
    drBPasskey = pk;
    assert.equal(await code(api.login({ email: 'dr.b@demo.meditrust', password: 'wrong-password' })), 'LOGIN_FAILED');
  });

  await t.test('T1: regulator sees five licences; public checks work', async () => {
    const lic = await reg.api.listLicences();
    assert.equal(lic.length, 5);
    assert.ok(lic.every((l) => l.status === 'active' && l.registerSource === 'DEMO-SEED'));
    const ck = await reg.api.checkLicence({ did: pharmX.did }); assert.equal(ck.status, 'active', JSON.stringify({ ck, did: pharmX.did }));
    assert.equal((await reg.api.checkLicence({ did: pharmY.did })).found, false);
  });

  await t.test('patient sign-up issues a DID and a health ID card (T0)', async () => {
    const api = createApiClient({ baseUrl: base });
    const r = await api.registerPatient({ email: 'new.patient@demo.meditrust', password: 'Test@12345', displayName: 'Test Patient', yearOfBirth: 2001 });
    assert.equal(r.user.role, 'patient');
    assert.equal(await code(api.registerPatient({ email: 'new.patient@demo.meditrust', password: 'Test@12345', displayName: 'X', yearOfBirth: 2001 })), 'EMAIL_TAKEN');
    const creds = await asha.api.getVaultCredentials();
    assert.ok(creds.some((c) => c.schemaId === 'sudophish-healthid-v1' && String(c.claims.health_id).startsWith('DEMO-HID-')));
  });

  // T0: doctor checks the patient's health ID before writing anything.
  const ident = await share(drA, asha, { purpose: 'patient-identity', patientDid: asha.did });
  await t.test('T0: doctor verifies the health ID card', () => {
    assert.equal(ident.status, 'verified');
    assert.ok(ident.result?.identity?.healthId.startsWith('DEMO-HID-'));
    assert.equal(ident.result?.disclosed.emergency_contact, undefined);
  });

  const draftBody = {
    patientDid: asha.did, identityRequestId: ident.requestId, orderType: 'medicine' as const,
    patient: { name: 'Meera', ageBand: '0-5' as const, weightKg: 14.5 }, diagnosis: 'Viral fever',
    medicine: { generic: 'Paracetamol', strength: '500 mg', form: 'tablet' as const, dosage: '1 tablet every 6 hours', quantityTotal: 10, maxPerFill: 5, schedule: 'OTC' as const },
  };

  await t.test('T2 attacks: no health ID check, missing weight, wrong passkey', async () => {
    assert.equal(await code(drA.api.createOrderDraft({ ...draftBody, identityRequestId: '00000000-0000-4000-8000-000000000000' })), 'NOT_FOUND');
    assert.equal(await code(drA.api.createOrderDraft({ ...draftBody, patient: { name: 'Meera', ageBand: '0-5' } })), 'WEIGHT_REQUIRED');
    const d = await drA.api.createOrderDraft(draftBody);
    const other = new SoftPasskey();
    assert.equal(await code(drA.api.issueOrder({ draftId: d.draftId, passkeyAssertion: drA.passkey.assert('d3JvbmctY2hhbGxlbmdlLXdyb25nLWNoYWxsZW5nZS13cm9uZw') })), 'AUTHORISATION_MISMATCH');
    assert.equal(await code(drA.api.issueOrder({ draftId: d.draftId, passkeyAssertion: other.assert((d.webauthnOptions as { challenge: string }).challenge) })), 'PASSKEY_NOT_BOUND');
  });

  const draft = await drA.api.createOrderDraft(draftBody);
  const order = await drA.api.issueOrder({ draftId: draft.draftId, passkeyAssertion: drA.passkey.assert((draft.webauthnOptions as { challenge: string }).challenge) });
  const token = (decodeQr(order.orderQr).payload as OrdPayload).t;

  await t.test('T2: order issued from Dr A, held by Asha, public QR shows no medical data', async () => {
    assert.equal(await code(drA.api.issueOrder({ draftId: draft.draftId, passkeyAssertion: drA.passkey.assert((draft.webauthnOptions as { challenge: string }).challenge) })), 'DRAFT_ALREADY_USED');
    const held = (await asha.api.getVaultCredentials()).find((c) => c.credentialId === order.credentialId);
    assert.ok(held?.orderQr);
    assert.equal(held?.issuerDid, drA.did);
    assert.equal(held?.claims.diagnosis, 'Viral fever');
    const pub = await createApiClient({ baseUrl: base }).verifyOrderQr({ orderToken: token });
    assert.equal(pub.outcome, 'valid');
    assert.equal(pub.authorisation?.passkeyVerified, true);
    const text = JSON.stringify(pub);
    for (const secret of ['Paracetamol', 'Viral', 'Meera', 'DEMO-HID']) assert.ok(!text.includes(secret), `public page leaks ${secret}`);
    assert.equal((await createApiClient({ baseUrl: base }).verifyOrderQr({ orderToken: 'forged-token' })).outcome, 'invalid');
  });

  await t.test('unlicensed Pharmacy Y is refused before anything is shared', async () => {
    const r = await share(pharmY, asha, { purpose: 'dispense', orderToken: token });
    assert.equal(r.status, 'failed');
    assert.equal(r.errorCode, 'VERIFIER_NOT_LICENSED');
    assert.deepEqual(r.result?.disclosed, {});
  });

  await t.test('the vault cannot over-share (diagnosis)', async () => {
    const req = await pharmX.api.createPresentationRequest({ purpose: 'dispense', orderToken: token });
    assert.equal(await code(asha.api.respondPresentationRequest({ requestId: req.requestId }, { credentialId: order.credentialId, disclose: ['drug_generic', 'diagnosis'] })), 'DISCLOSURE_NOT_ALLOWED');
  });

  // T4: a fresh batch for the counter, sent to Pharmacy X (with invoice).
  const batch = await maker.api.createBatch({ brand: 'Feverex', generic: 'Paracetamol', strength: '500 mg', formulationVersion: 'v2-2026', batchNo: 'TST1', mfgDate: '2026-10-01', expiryDate: '2028-09-30', mfgLicenceNo: 'TN/25/1234', packCount: 12 });
  await t.test('T4: dispatch checks the pharmacy licence and issues batch + invoice', async () => {
    assert.equal(batch.packs.length, 12);
    assert.match(batch.metadataHash, /^0x[0-9a-f]{64}$/);
    assert.equal(await code(maker.api.dispatchBatch({ batchNo: 'TST1' }, { pharmacyDid: pharmY.did, quantity: 2, unitPrice: '18.00' })), 'VERIFIER_NOT_LICENSED');
    const d = await maker.api.dispatchBatch({ batchNo: 'TST1' }, { pharmacyDid: pharmX.did, quantity: 10, unitPrice: '18.00' });
    assert.equal(d.assetOwnerDid, pharmX.did);
    const stock = await pharmX.api.listStock();
    const s = stock.find((x) => x.batchNo === 'TST1');
    assert.equal(s?.maker.licenceStatus, 'active');
    assert.equal(s?.invoice?.totalAmount, '189.00');
    const held = await pharmX.api.listHeldCredentials();
    assert.ok(held.some((c) => c.schemaId === 'sudophish-record-v1' && c.claims.record_type === 'invoice'));
    const hist = await pharmX.api.getBatchHistory({ batchNo: 'TST1' });
    assert.deepEqual(hist.map((h) => h.event), ['created', 'transferred']);
  });

  await t.test('fill counter: 5 + 5, then used up everywhere; copied pack caught', async () => {
    const v1 = await share(pharmX, asha, { purpose: 'dispense', orderToken: token });
    assert.equal(v1.status, 'verified', JSON.stringify(v1.result?.checks));
    assert.equal(v1.result?.order?.quantityLeft, 10);
    assert.equal(v1.result?.disclosed.diagnosis, undefined);
    assert.equal(v1.result?.disclosed.content_salt, undefined);
    for (const n of ['signature', 'revocation_status', 'holder_binding', 'doctor_passkey', 'doctor_licence_active', 'verifier_licensed']) {
      assert.ok(v1.result?.checks.find((c) => c.name === n)?.ok, `check ${n}`);
    }
    const pack1 = await pharmX.api.verifyPack({ qr: batch.packs[0].qr, context: 'dispense' });
    assert.equal(pack1.result, 'genuine');
    assert.equal(await code(pharmX.api.createDispense({ requestId: v1.requestId, quantity: 6, lineItems: [{ name: 'Feverex 500', qty: 6, unitPrice: '2.00', batchNo: 'TST1' }] })), 'QUANTITY_EXCEEDS_LIMIT');
    const d1 = await pharmX.api.createDispense({ requestId: v1.requestId, quantity: 5, lineItems: [{ name: 'Feverex 500 mg', qty: 5, unitPrice: '2.00', batchNo: 'TST1', serials: [batch.packs[0].serial] }] });
    assert.equal(d1.quantityLeft, 5);
    assert.equal(await code(pharmX.api.createDispense({ requestId: v1.requestId, quantity: 1, lineItems: [{ name: 'x', qty: 1, unitPrice: '2.00', batchNo: 'TST1' }] })), 'REQUEST_ALREADY_USED');
    assert.equal((await pharmX.api.verifyPack({ qr: batch.packs[0].qr, context: 'dispense' })).result, 'already_dispensed');
    const v2 = await share(pharmX, asha, { purpose: 'dispense', orderToken: token });
    const d2 = await pharmX.api.createDispense({ requestId: v2.requestId, quantity: 5, lineItems: [{ name: 'Feverex 500 mg', qty: 5, unitPrice: '2.00', batchNo: 'TST1', serials: [batch.packs[1].serial] }] });
    assert.equal(d2.quantityLeft, 0);
    assert.equal(d2.orderRevoked, true);
    const v3 = await share(pharmX, asha, { purpose: 'dispense', orderToken: token });
    assert.equal(v3.status, 'failed');
    assert.equal((await createApiClient({ baseUrl: base }).verifyOrderQr({ orderToken: token })).outcome, 'used_up');
    const receipts = (await asha.api.getVaultCredentials()).filter((c) => c.claims.record_type === 'receipt');
    assert.equal(receipts.length, 2);
    assert.deepEqual(receipts[0].claims.batch_nos, ['TST1']);
  });

  await t.test('T2 → T3: test order, lab report with encrypted PDF, shared with the doctor', async () => {
    const d = await drA.api.createOrderDraft({ patientDid: asha.did, identityRequestId: ident.requestId, orderType: 'test', patient: { name: 'Asha', ageBand: '18-59' }, test: { tests: ['CBC'], notes: 'No fasting' } });
    const o = await drA.api.issueOrder({ draftId: d.draftId, passkeyAssertion: drA.passkey.assert((d.webauthnOptions as { challenge: string }).challenge) });
    const t2 = (decodeQr(o.orderQr).payload as OrdPayload).t;
    const wrong = await share(pharmX, asha, { purpose: 'dispense', orderToken: t2 }, undefined, o.credentialId);
    assert.equal(wrong.errorCode, 'WRONG_ORDER_TYPE');
    const v = await share(lab, asha, { purpose: 'run-test', orderToken: t2 });
    assert.equal(v.status, 'verified', JSON.stringify(v.result?.checks));
    assert.equal(v.result?.disclosed.drug_generic, undefined);
    const pdf = Buffer.from('%PDF-1.4 demo CBC report: Hb 12.8 g/dL');
    const rep = await lab.api.createTestReport({ requestId: v.requestId, tests: ['CBC'], resultSummary: 'Hb 12.8 g/dL — normal', reportBase64: pdf.toString('base64'), totalAmount: '350.00' });
    assert.equal(rep.orderRevoked, true);
    const held = (await asha.api.getVaultCredentials()).find((c) => c.credentialId === rep.credentialId)!;
    const f = await asha.api.getFile({ ref: held.report!.ref });
    const blob = Buffer.from(f.ciphertextBase64, 'base64');
    assert.equal(createHash('sha256').update(blob).digest('hex'), held.claims.report_sha256);
    const dc = createDecipheriv('aes-256-gcm', Buffer.from(held.report!.key, 'base64url'), blob.subarray(0, 12));
    dc.setAuthTag(blob.subarray(blob.length - 16));
    assert.equal(Buffer.concat([dc.update(blob.subarray(12, blob.length - 16)), dc.final()]).toString(), pdf.toString());
    const toDoc = await share(drA, asha, { purpose: 'report-to-doctor', patientDid: asha.did }, ['result_summary', 'tests', 'patient_name'], rep.credentialId);
    assert.equal(toDoc.status, 'verified');
    assert.equal(toDoc.result?.disclosed.result_summary, 'Hb 12.8 g/dL — normal');
    assert.equal(toDoc.result?.disclosed.total_amount, undefined);
    const issued = await lab.api.listIssuedRecords();
    assert.equal(issued[0].recordType, 'test_report');
  });

  await t.test('recall reaches the patient through her receipt; counter and public pages block it', async () => {
    assert.equal(await code(reg.api.createRecall({ batchNo: 'TST1', action: 'recall', reasonCode: 'quality_recall', reasonText: 'not allowed', severity: 'high' })), 'FORBIDDEN');
    const r = await maker.api.createRecall({ batchNo: 'TST1', action: 'recall', reasonCode: 'quality_recall', reasonText: 'Failed stability test; stop use', severity: 'critical' });
    assert.equal(r.patientsNotified, 1);
    const alerts = await asha.api.getVaultAlerts();
    assert.ok(alerts.some((a) => a.kind === 'recall' && a.batchNo === 'TST1'));
    assert.equal((await createApiClient({ baseUrl: base }).verifyPack({ qr: batch.packs[5].qr, context: 'public' })).result, 'recalled');
    assert.ok((await pharmX.api.listStockToReturn()).some((x) => x.batchNo === 'TST1' && x.quantityHeld === 8));
    assert.ok((await createApiClient({ baseUrl: base }).listRecalls()).some((x) => x.batchNo === 'TST1'));
  });

  await t.test('T1: suspend Dr B → cannot order; reinstate; only the issuer may act', async () => {
    const drB = await signIn('dr.b@demo.meditrust', 'register', 'http://localhost:5101', drBPasskey);
    const lic = (await reg.api.listLicences()).find((l) => l.holderDid === drB.did)!;
    assert.equal(await code(maker.api.suspendCredential({ credentialId: lic.credentialId }, { reasonCode: 'under_inquiry', reasonText: 'not my licence' })), 'NOT_ISSUER');
    await reg.api.suspendCredential({ credentialId: lic.credentialId }, { reasonCode: 'under_inquiry', reasonText: 'Under council inquiry (demo)' });
    assert.equal(await code(drB.api.createOrderDraft({ ...draftBody, identityRequestId: ident.requestId })), 'LICENCE_INACTIVE');
    assert.equal((await createApiClient({ baseUrl: base }).getDoctorProfile({ doctorDid: drB.did })).licence.status, 'suspended');
    await reg.api.reinstateCredential({ credentialId: lic.credentialId }, { note: 'Inquiry closed' });
    assert.equal((await drB.api.getMyLicence()).status, 'active');
  });

  await t.test('Doctor Identity QR: live check with passkey and match code', async () => {
    const pub = createApiClient({ baseUrl: base });
    const c = await pub.startDoctorCheck({ doctorDid: drA.did });
    const pending = (await drA.api.listPendingDoctorChecks()).find((p) => p.checkId === c.checkId)!;
    assert.equal(pending.matchCode, c.matchCode);
    await drA.api.respondDoctorCheck({ checkId: c.checkId }, { allow: true, passkeyAssertion: drA.passkey.assert(pending.challenge) });
    const done = await pub.getDoctorCheck({ checkId: c.checkId });
    assert.equal(done.status, 'verified');
    assert.equal(done.doctor?.name, 'Anitha Rao');
  });

  await t.test('doctor cancels an order; audit chain intact', async () => {
    const d = await drA.api.createOrderDraft(draftBody);
    const o = await drA.api.issueOrder({ draftId: d.draftId, passkeyAssertion: drA.passkey.assert((d.webauthnOptions as { challenge: string }).challenge) });
    await drA.api.cancelOrder({ orderId: o.orderId }, { reasonCode: 'cancelled_by_doctor', reasonText: 'Wrong strength' });
    assert.equal((await createApiClient({ baseUrl: base }).verifyOrderQr({ orderToken: (decodeQr(o.orderQr).payload as OrdPayload).t })).outcome, 'cancelled');
    assert.ok((await asha.api.getVaultAlerts()).some((a) => a.kind === 'order_cancelled'));
    const hist = await drA.api.listMyOrders();
    assert.ok(hist.length >= 3);
    const audit = await reg.api.verifyAuditChain();
    assert.equal(audit.ok, true);
    assert.ok(audit.length > 20);
  });
});
