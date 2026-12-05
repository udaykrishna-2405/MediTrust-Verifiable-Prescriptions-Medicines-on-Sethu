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
import { createApiClient, decodeQr, MediTrustApiError, DISCLOSURE, type ApiClient, type OrdPayload, type RecPayload } from '@meditrust/shared';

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

interface Actor { api: ApiClient; did: string; token: string }

async function signIn(email: string): Promise<Actor> {
  let token = '';
  const api = createApiClient({ baseUrl: base, getToken: () => token });
  const r = await api.login({ email, password: fixtures.pw });
  token = r.token;
  return { api, did: r.user.did!, token };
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
  const asha = await signIn('asha@demo.meditrust');
  const pharmX = await signIn('counter@pharmacyx.demo');
  const pharmY = await signIn('counter@pharmacyy.demo');
  const lab = await signIn('desk@apexdiag.demo');
  const maker = await signIn('qa@pharmaco.demo');

  await t.test('a newer request to the same patient closes the older duplicate', async () => {
    const first = await drA.api.createPresentationRequest({ purpose: 'patient-identity', patientDid: asha.did });
    const second = await drA.api.createPresentationRequest({ purpose: 'patient-identity', patientDid: asha.did });
    const inbox = (await asha.api.getVaultRequests()).filter((i) => i.requestId === first.requestId || i.requestId === second.requestId);
    assert.deepEqual(inbox.map((i) => i.requestId), [second.requestId]);
    assert.equal((await drA.api.getPresentationRequest({ requestId: first.requestId })).status, 'expired');
    assert.equal(await code(asha.api.respondPresentationRequest({ requestId: first.requestId }, { credentialId: 'x', disclose: ['age_band'] })), 'REQUEST_EXPIRED');
  });

  await t.test('sign-in is email + password only, for every role', async () => {
    const api = createApiClient({ baseUrl: base });
    const r = await api.login({ email: 'dr.b@demo.meditrust', password: fixtures.pw });
    assert.ok(r.token && r.user.role === 'doctor');
    assert.equal(await code(api.login({ email: 'dr.b@demo.meditrust', password: 'wrong-password' })), 'LOGIN_FAILED');
    assert.equal(await code(api.login({ email: 'nobody@demo.meditrust', password: fixtures.pw })), 'LOGIN_FAILED');
  });

  await t.test('T1: regulator sees five licences; public checks work', async () => {
    const lic = await reg.api.listLicences();
    assert.equal(lic.length, 5);
    assert.ok(lic.every((l) => l.status === 'active' && l.registerSource === 'TN-HEALTH-REGISTER'));
    const ck = await reg.api.checkLicence({ did: pharmX.did }); assert.equal(ck.status, 'active', JSON.stringify({ ck, did: pharmX.did }));
    assert.equal((await reg.api.checkLicence({ did: pharmY.did })).found, false);
    // Triangle #4: the doctor checks the lab's licence live (Government → lab licence → doctor)
    const labLic = await drA.api.checkLicence({ did: lab.did });
    assert.deepEqual([labLic.found, labLic.licenceType, labLic.status], [true, 'lab', 'active']);
  });

  await t.test('patient sign-up issues a DID and a health ID card (T0)', async () => {
    const api = createApiClient({ baseUrl: base });
    const r = await api.registerPatient({ email: 'new.patient@demo.meditrust', password: 'Test@12345', displayName: 'Test Patient', yearOfBirth: 2001 });
    assert.equal(r.user.role, 'patient');
    assert.equal(await code(api.registerPatient({ email: 'new.patient@demo.meditrust', password: 'Test@12345', displayName: 'X', yearOfBirth: 2001 })), 'EMAIL_TAKEN');
    const creds = await asha.api.getVaultCredentials();
    assert.ok(creds.some((c) => c.schemaId === 'sudophish-healthid-v1' && String(c.claims.health_id).startsWith('MT-HID-')));
  });

  // T0: doctor checks the patient's health ID before writing anything.
  const ident = await share(drA, asha, { purpose: 'patient-identity', patientDid: asha.did });
  await t.test('T0: doctor verifies the health ID card', () => {
    assert.equal(ident.status, 'verified');
    assert.ok(ident.result?.identity?.healthId.startsWith('MT-HID-'));
    assert.equal(ident.result?.disclosed.emergency_contact, undefined);
  });

  const draftBody = {
    patientDid: asha.did, identityRequestId: ident.requestId, orderType: 'medicine' as const,
    patient: { name: 'Meera', ageBand: '0-5' as const, weightKg: 14.5 }, diagnosis: 'Viral fever',
    medicine: { generic: 'Paracetamol', strength: '500 mg', form: 'tablet' as const, dosage: '1 tablet every 6 hours', quantityTotal: 10, maxPerFill: 5, schedule: 'OTC' as const },
  };

  await t.test('T2 attacks: no health ID check, missing weight, wrong confirmation, another doctor', async () => {
    assert.equal(await code(drA.api.createOrderDraft({ ...draftBody, identityRequestId: '00000000-0000-4000-8000-000000000000' })), 'NOT_FOUND');
    assert.equal(await code(drA.api.createOrderDraft({ ...draftBody, patient: { name: 'Meera', ageBand: '0-5' } })), 'WEIGHT_REQUIRED');
    const d = await drA.api.createOrderDraft(draftBody);
    assert.equal(await code(drA.api.issueOrder({ draftId: d.draftId, confirmContentHash: '0'.repeat(64) })), 'AUTHORISATION_MISMATCH');
    const drB = await signIn('dr.b@demo.meditrust');
    assert.equal(await code(drB.api.issueOrder({ draftId: d.draftId, confirmContentHash: d.contentHash })), 'NOT_FOUND');
  });

  const draft = await drA.api.createOrderDraft(draftBody);
  const order = await drA.api.issueOrder({ draftId: draft.draftId, confirmContentHash: draft.contentHash });
  const token = (decodeQr(order.orderQr).payload as OrdPayload).t;

  await t.test('T2: order issued from Dr A, held by Asha, public QR shows no medical data', async () => {
    assert.equal(await code(drA.api.issueOrder({ draftId: draft.draftId, confirmContentHash: draft.contentHash })), 'DRAFT_ALREADY_USED');
    const held = (await asha.api.getVaultCredentials()).find((c) => c.credentialId === order.credentialId);
    assert.ok(held?.orderQr);
    assert.equal(held?.issuerDid, drA.did);
    assert.equal(held?.claims.diagnosis, 'Viral fever');
    const pub = await createApiClient({ baseUrl: base }).verifyOrderQr({ orderToken: token });
    assert.equal(pub.outcome, 'valid');
    assert.equal(pub.authorisation?.approvalVerified, true);
    // reprint: the doctor and the patient get the full prescription with the same Order QR; nobody else
    const rx = await drA.api.getPrescriptionPrint({ orderId: order.orderId });
    assert.equal(rx.doctor.hospital, "Sunrise Children's Hospital, Chennai");
    assert.equal((await drA.api.updateMyOrganisation({ orgName: 'Sunrise Children\'s Hospital, Chennai' })).orgName, "Sunrise Children's Hospital, Chennai");
    assert.equal(await code(asha.api.updateMyOrganisation({ orgName: 'Hacker Hospital' })), 'FORBIDDEN');
    assert.equal(rx.orderQr, order.orderQr);
    assert.equal(rx.patient.name, 'Meera');
    assert.equal(rx.medicine?.generic, 'Paracetamol');
    assert.ok(rx.patient.healthId?.startsWith('MT-HID-'));
    assert.equal((await asha.api.getPrescriptionPrint({ orderId: order.orderId })).verifyUrl, order.verifyUrl);
    assert.equal(await code(pharmX.api.getPrescriptionPrint({ orderId: order.orderId })), 'FORBIDDEN');
    const text = JSON.stringify(pub);
    for (const secret of ['Paracetamol', 'Viral', 'Meera', 'MT-HID']) assert.ok(!text.includes(secret), `public page leaks ${secret}`);
    assert.equal((await createApiClient({ baseUrl: base }).verifyOrderQr({ orderToken: 'forged-token' })).outcome, 'invalid');
    // tampering with the stored approval (e.g. a database edit) is caught by the seal
    const { q } = await import('../src/db');
    const [row] = await q<{ doctor_authz_id: string; seal: string }>('SELECT o.doctor_authz_id, d.approval_seal AS seal FROM orders o JOIN doctor_authorisations d ON d.id = o.doctor_authz_id WHERE o.credential_id = $1', [order.credentialId]);
    await q('UPDATE doctor_authorisations SET approval_seal = $2 WHERE id = $1', [row.doctor_authz_id, 'f'.repeat(64)]);
    assert.equal((await createApiClient({ baseUrl: base }).verifyOrderQr({ orderToken: token })).outcome, 'authorisation_invalid');
    await q('UPDATE doctor_authorisations SET approval_seal = $2 WHERE id = $1', [row.doctor_authz_id, row.seal]);
    assert.equal((await createApiClient({ baseUrl: base }).verifyOrderQr({ orderToken: token })).outcome, 'valid');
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
    // the maker withdraws a second, mistaken invoice: the pharmacy's stock shows it at once, with the reason
    await maker.api.createBatch({ batchNo: 'INV2', brand: 'Calpol', generic: 'Paracetamol', strength: '500 mg', formulationVersion: 'v1', mfgLicenceNo: 'TN/25/1234', mfgDate: '2026-11-01', expiryDate: '2028-10-31', packCount: 2 });
    const d2 = await maker.api.dispatchBatch({ batchNo: 'INV2' }, { pharmacyDid: pharmX.did, quantity: 1, unitPrice: '18.00' });
    await maker.api.revokeCredential({ credentialId: d2.invoiceCredentialId }, { reasonCode: 'issued_in_error', reasonText: 'Duplicate invoice, re-issued' });
    const inv = (await pharmX.api.listStock()).find((x) => x.invoice?.credentialId === d2.invoiceCredentialId)?.invoice;
    assert.equal(inv?.status, 'revoked');
    assert.equal(inv?.reason, 'Duplicate invoice, re-issued');
    assert.equal((await pharmX.api.listStock()).find((x) => x.invoice?.credentialId === d.invoiceCredentialId)?.invoice?.status, 'active');
    // a reorder: the same batch to the same pharmacy again is a new shipment with its own invoice
    const again = await maker.api.dispatchBatch({ batchNo: 'TST1' }, { pharmacyDid: pharmX.did, quantity: 1, unitPrice: '18.00' });
    assert.notEqual(again.dispatchId, d.dispatchId);
    assert.equal((await pharmX.api.listStock()).filter((x) => x.batchNo === 'TST1').length, 2);
    assert.equal(await code(maker.api.dispatchBatch({ batchNo: 'TST1' }, { pharmacyDid: pharmX.did, quantity: 50, unitPrice: '18.00' })), 'VALIDATION_FAILED'); // more than is left
    // printable invoice: seller, buyer, GST split, totals; readable by the maker and the pharmacy only
    const inv1 = await maker.api.getInvoice({ credentialId: d.invoiceCredentialId });
    assert.equal(inv1.buyer.name, 'Pharmacy X');
    assert.equal(inv1.lines[0].quantity, 10);
    assert.equal(inv1.subtotal, '180.00'); assert.equal(inv1.gstAmount, '9.00'); assert.equal(inv1.total, '189.00');
    assert.ok(inv1.invoiceNo.startsWith('INV-'));
    assert.equal((await pharmX.api.getInvoice({ credentialId: d.invoiceCredentialId })).invoiceNo, inv1.invoiceNo);
    const inv2 = await maker.api.getInvoice({ credentialId: d2.invoiceCredentialId });
    assert.equal(inv2.status, 'revoked');
    assert.equal((await createApiClient({ baseUrl: base }).verifyRecordQr({ token: (decodeQr(inv2.recordQr).payload as RecPayload).t })).outcome, 'withdrawn');
    assert.equal(await code(pharmY.api.getInvoice({ credentialId: d.invoiceCredentialId })), 'FORBIDDEN');
    const hist = await pharmX.api.getBatchHistory({ batchNo: 'TST1' });
    assert.deepEqual(hist.map((h) => h.event), ['created', 'transferred', 'transferred']); // first shipment + reorder
  });

  await t.test('fill counter: 5 + 5, then used up everywhere; copied pack caught', async () => {
    const v1 = await share(pharmX, asha, { purpose: 'dispense', orderToken: token });
    assert.equal(v1.status, 'verified', JSON.stringify(v1.result?.checks));
    assert.equal(v1.result?.order?.quantityLeft, 10);
    assert.equal(v1.result?.disclosed.diagnosis, undefined);
    assert.equal(v1.result?.disclosed.content_salt, undefined);
    for (const n of ['signature', 'revocation_status', 'holder_binding', 'doctor_approval', 'doctor_licence_active', 'verifier_licensed']) {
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
    const seen = (await asha.api.getPresentationRequest({ requestId: v2.requestId })).order;
    assert.deepEqual([seen?.state, seen?.quantityLeft, seen?.quantityTotal, seen?.orderType], ['used_up', 0, 10, 'medicine']);
    // used up: refused at scan time, before the patient is asked
    assert.equal(await code(pharmX.api.createPresentationRequest({ purpose: 'dispense', orderToken: token })), 'ORDER_USED_UP');
    assert.equal((await createApiClient({ baseUrl: base }).verifyOrderQr({ orderToken: token })).outcome, 'used_up');
    const receipts = (await asha.api.getVaultCredentials()).filter((c) => c.claims.record_type === 'receipt');
    assert.equal(receipts.length, 2);
    assert.deepEqual(receipts[0].claims.batch_nos, ['TST1']);
  });

  await t.test('T2 → T3: test order, lab report with encrypted PDF, shared with the doctor', async () => {
    const d = await drA.api.createOrderDraft({ patientDid: asha.did, identityRequestId: ident.requestId, orderType: 'test', patient: { name: 'Asha', ageBand: '18-59' }, test: { tests: ['CBC'], notes: 'No fasting' } });
    const o = await drA.api.issueOrder({ draftId: d.draftId, confirmContentHash: d.contentHash });
    const t2 = (decodeQr(o.orderQr).payload as OrdPayload).t;
    assert.equal(await code(pharmX.api.createPresentationRequest({ purpose: 'dispense', orderToken: t2 })), 'WRONG_ORDER_TYPE'); // a test order at a pharmacy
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
    // Record QR on the printed report: a doctor scans it without signing in
    const printed = await lab.api.getIssuedRecord({ credentialId: rep.credentialId });
    assert.equal(held.verifyUrl, printed.verifyUrl);
    const recT = (decodeQr(printed.recordQr).payload as RecPayload).t;
    const pub = createApiClient({ baseUrl: base });
    const rv = await pub.verifyRecordQr({ token: recT });
    assert.equal(rv.outcome, 'valid');
    assert.equal(rv.recordType, 'test_report');
    assert.ok(rv.details?.some((d) => d.label === 'Result summary' && d.value.includes('Hb 12.8')));
    assert.equal(rv.reportSha256, held.claims.report_sha256);
    assert.equal((await pub.verifyRecordQr({ token: recT.slice(0, -2) + 'AA' })).outcome, 'invalid');
    // the same bytes decrypt with the pure-JS AES-GCM the vault now uses (works on plain-http LAN pages)
    const { gcm } = await import('@noble/ciphers/aes.js');
    const key = Buffer.from(held.report!.key, 'base64url');
    assert.equal(Buffer.from(gcm(new Uint8Array(key), new Uint8Array(blob.subarray(0, 12))).decrypt(new Uint8Array(blob.subarray(12)))).toString(), pdf.toString());
    // the order is closed: scanning it again is refused before the patient is asked, with the test wording
    assert.equal(await code(lab.api.createPresentationRequest({ purpose: 'run-test', orderToken: t2 })), 'TEST_ALREADY_REPORTED');
    assert.equal((await asha.api.getVaultCredentials()).find((c) => c.credentialId === o.credentialId)?.orderState, 'used_up');
    // the lab can open what it issued again: claims, bill and the report key; the file is the lab's and Asha's only
    const again = await lab.api.getIssuedRecord({ credentialId: rep.credentialId });
    assert.equal(again.claims.result_summary, 'Hb 12.8 g/dL — normal');
    assert.equal(again.claims.total_amount, '350.00');
    assert.equal(again.report?.sha256, held.claims.report_sha256);
    assert.equal(await code(pharmX.api.getIssuedRecord({ credentialId: rep.credentialId })), 'FORBIDDEN');
    assert.equal(await code(pharmX.api.getFile({ ref: again.report!.ref })), 'FILE_NOT_FOUND');
    assert.equal((await lab.api.getFile({ ref: again.report!.ref })).sha256, held.claims.report_sha256);
    const toDoc = await share(drA, asha, { purpose: 'report-to-doctor', patientDid: asha.did }, ['result_summary', 'tests', 'patient_name'], rep.credentialId);
    assert.equal(toDoc.status, 'verified');
    assert.equal(toDoc.result?.disclosed.result_summary, 'Hb 12.8 g/dL — normal');
    assert.equal(toDoc.result?.disclosed.total_amount, undefined);
    assert.equal(toDoc.result?.report, undefined); // patient did not share the file
    assert.equal(await code(drA.api.getFile({ ref: again.report!.ref })), 'FILE_NOT_FOUND');
    const withPdf = await share(drA, asha, { purpose: 'report-to-doctor', patientDid: asha.did }, ['result_summary', 'tests', 'patient_name', 'report_ref', 'report_sha256'], rep.credentialId);
    const k = withPdf.result!.report!;
    // From the paper: the doctor scans the Record QR and asks that report's patient for the PDF
    const fromPaper = await drA.api.createPresentationRequest({ purpose: 'report-to-doctor', recordToken: recT });
    const inboxItem = (await asha.api.getVaultRequests()).find((i) => i.requestId === fromPaper.requestId);
    assert.equal(inboxItem?.credentialId, rep.credentialId);
    await asha.api.respondPresentationRequest({ requestId: fromPaper.requestId }, { credentialId: rep.credentialId, disclose: ['tests', 'result_summary', 'report_ref', 'report_sha256'] });
    assert.equal((await drA.api.getPresentationRequest({ requestId: fromPaper.requestId })).result?.report?.ref, k.ref);
    const df = await drA.api.getFile({ ref: k.ref });
    const fb = Buffer.from(df.ciphertextBase64, 'base64');
    assert.equal(createHash('sha256').update(fb).digest('hex'), k.sha256);
    const dd = createDecipheriv('aes-256-gcm', Buffer.from(k.key, 'base64url'), fb.subarray(0, 12));
    dd.setAuthTag(fb.subarray(fb.length - 16));
    assert.equal(Buffer.concat([dd.update(fb.subarray(12, fb.length - 16)), dd.final()]).toString(), pdf.toString());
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
    assert.ok((await pharmX.api.listStockToReturn()).some((x) => x.batchNo === 'TST1' && x.quantityHeld === 9));
    assert.ok((await createApiClient({ baseUrl: base }).listRecalls()).some((x) => x.batchNo === 'TST1'));
  });

  await t.test('T1: suspend Dr B → cannot order; reinstate; only the issuer may act', async () => {
    const drB = await signIn('dr.b@demo.meditrust');
    const lic = (await reg.api.listLicences()).find((l) => l.holderDid === drB.did)!;
    assert.equal(await code(maker.api.suspendCredential({ credentialId: lic.credentialId }, { reasonCode: 'under_inquiry', reasonText: 'not my licence' })), 'NOT_ISSUER');
    await reg.api.suspendCredential({ credentialId: lic.credentialId }, { reasonCode: 'under_inquiry', reasonText: 'Under council inquiry' });
    assert.equal(await code(drB.api.createOrderDraft({ ...draftBody, identityRequestId: ident.requestId })), 'LICENCE_INACTIVE');
    assert.equal((await createApiClient({ baseUrl: base }).getDoctorProfile({ doctorDid: drB.did })).licence.status, 'suspended');
    await reg.api.reinstateCredential({ credentialId: lic.credentialId }, { note: 'Inquiry closed' });
    assert.equal((await drB.api.getMyLicence()).status, 'active');
    const alerts = (await reg.api.listAlerts()).filter((x) => x.ref === lic.credentialId);
    assert.deepEqual(alerts.map((x) => x.kind).sort(), ['licence_reinstated', 'licence_suspended']);
    assert.ok(alerts.find((x) => x.kind === 'licence_reinstated')!.detail.includes('reinstated — Inquiry closed'));
  });

  await t.test('Doctor Identity QR: live check with match code', async () => {
    const pub = createApiClient({ baseUrl: base });
    const c = await pub.startDoctorCheck({ doctorDid: drA.did });
    const pending = (await drA.api.listPendingDoctorChecks()).find((p) => p.checkId === c.checkId)!;
    assert.equal(pending.matchCode, c.matchCode);
    await drA.api.respondDoctorCheck({ checkId: c.checkId }, { allow: true });
    const done = await pub.getDoctorCheck({ checkId: c.checkId });
    assert.equal(done.status, 'verified');
    assert.equal(done.doctor?.name, 'Anitha Rao');
  });

  await t.test('doctor cancels an order; audit chain intact', async () => {
    const d = await drA.api.createOrderDraft(draftBody);
    const o = await drA.api.issueOrder({ draftId: d.draftId, confirmContentHash: d.contentHash });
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
