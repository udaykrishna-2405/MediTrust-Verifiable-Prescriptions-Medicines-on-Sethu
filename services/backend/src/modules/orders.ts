/**
 * T2 · Doctor orders. The doctor first verifies the patient's health ID (T0), then:
 *   1. draft — licence active on Sethu, fixed issued_at + salt, content hash returned
 *   2. issue — passkey assertion over that exact hash, licence re-checked, credential issued
 *      from the doctor's own DID to the patient. The fill counter lives in `orders`.
 */
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import {
  IssueOrderSchema, OrderDraftSchema, RevokeSchema, SCHEMA_IDS, encodeQr, newContentSalt, orderContentHash, verifyWebUrl,
  type OrderClaims, type OrderSummary, type OrderVerifyResult,
} from '@meditrust/shared';
import { config } from '../config';
import { one, q } from '../db';
import { audit } from '../audit';
import { authenticationOptions, requireAuth, requirePasskey, verifyAssertion, challengeForHash } from '../auth';
import { sethu } from '../sethu';
import { ah, fail, parse } from '../util/http';
import { decrypt, decryptJson, encrypt, encryptJson, randomToken, sha256Hex } from '../util/crypto';
import { addDays, endOfDay, licenceCheck, licenceOf, logStatusChange, nowIso } from './common';
import { doctorAuthorisationValid, getRequest, resultOf } from './presentations';

interface Draft { claims: Omit<OrderClaims, 'content_hash' | 'doctor_authz_id'>; patientDid: string; validDays: number; identityRequestId: string }

export interface OrderRow {
  order_id_hash: string; order_id: string; credential_id: string; order_type: 'medicine' | 'test'; doctor_did: string; holder_did: string;
  content_hash: string; doctor_authz_id: string; verify_token_enc: Buffer; title: string; schedule: string | null;
  quantity_total: number | null; quantity_left: number | null; max_per_fill: number | null; fills: number; last_filled_at: string | null;
  status: string; valid_until: string; created_at: string;
}

export const orderTokenOf = (o: OrderRow): string => decrypt(o.verify_token_enc).toString('utf8');
export const orderQrOf = (o: OrderRow) => {
  const t = orderTokenOf(o);
  return { orderQr: encodeQr('ord', { v: 1, t }), verifyUrl: verifyWebUrl(config.VERIFY_WEB_URL, 'ord', { v: 1, t }) };
};

/** Current status, with expiry applied. */
export const orderStatus = (o: OrderRow): OrderSummary['status'] =>
  (o.status === 'issued' || o.status === 'partly_filled') && new Date(`${o.valid_until}T23:59:59Z`).getTime() < Date.now() ? 'expired' : (o.status as OrderSummary['status']);

/** Revoke an order on Sethu (issuer = the doctor's DID) and log why. */
export async function revokeOrder(o: OrderRow, reasonCode: 'used_up' | 'cancelled_by_doctor' | 'issued_in_error', reasonText: string, by?: string) {
  await sethu.revokeCredential(o.credential_id);
  await logStatusChange({ credentialId: o.credential_id, schemaId: SCHEMA_IDS.order, issuerDid: o.doctor_did, action: 'revoked', reasonCode, reasonText, visibility: 'restricted', by });
}

export const ordersRouter = Router();

ordersRouter.post('/api/orders/drafts', requireAuth('doctor'), ah(async (req, res) => {
  const b = parse(OrderDraftSchema, req.body);
  const me = req.account!;
  const lic = await licenceOf(me.did, 'doctor');
  if (!lic) fail(403, 'LICENCE_MISSING');
  if (lic!.status !== 'active') fail(403, 'LICENCE_INACTIVE', `Your licence is ${lic!.status} — you cannot issue orders`);
  await requirePasskey(me.id); // the order is signed with the doctor's passkey
  // T0: the patient's health ID must have been verified by this doctor, for this patient, recently.
  const idReq = await getRequest(b.identityRequestId);
  const identity = resultOf(idReq)?.identity;
  if (idReq.purpose !== 'patient-identity' || idReq.verifier_account !== me.id || idReq.status !== 'verified' || !identity
      || identity.patientDid !== b.patientDid || Date.now() - new Date(idReq.created_at).getTime() > 60 * 60_000) fail(409, 'HEALTH_ID_REQUIRED');
  if (b.orderType === 'medicine' && !b.medicine) fail(400, 'VALIDATION_FAILED', 'Medicine details are required');
  if (b.orderType === 'test' && !b.test) fail(400, 'VALIDATION_FAILED', 'Choose at least one test');
  if ((b.patient.ageBand === '0-5' || b.patient.ageBand === '6-12') && !b.patient.weightKg) fail(400, 'WEIGHT_REQUIRED');
  if (b.medicine && b.medicine.maxPerFill > b.medicine.quantityTotal) fail(400, 'VALIDATION_FAILED', 'Max per visit cannot exceed the total');

  const salt = newContentSalt();
  const issuedAt = nowIso();
  const claims: Draft['claims'] = {
    order_id: randomUUID(), order_type: b.orderType, prescriber_name: lic!.holder_name, prescriber_reg_no: lic!.licence_no, issued_at: issuedAt,
    patient_name: b.patient.name, health_id: identity!.healthId, age_band: b.patient.ageBand,
    ...(b.patient.weightKg ? { weight_kg: b.patient.weightKg } : {}),
    ...(b.diagnosis ? { diagnosis: b.diagnosis } : {}),
    ...(b.medicine ? { drug_generic: b.medicine.generic, strength: b.medicine.strength, form: b.medicine.form, dosage: b.medicine.dosage,
      quantity_total: b.medicine.quantityTotal, max_per_fill: b.medicine.maxPerFill, schedule: b.medicine.schedule } : {}),
    ...(b.test ? { tests: b.test.tests, ...(b.test.notes ? { test_notes: b.test.notes } : {}) } : {}),
    content_salt: salt,
  };
  const { content_salt: _s, ...hashClaims } = claims;
  const contentHash = await orderContentHash({ issuerDid: me.did, holderDid: b.patientDid, issuedAt, salt, claims: hashClaims as never });
  const draft: Draft = { claims, patientDid: b.patientDid, validDays: b.validDays ?? (b.orderType === 'medicine' ? 30 : 14), identityRequestId: b.identityRequestId };
  const row = (await one<{ draft_id: string; expires_at: string }>(
    'INSERT INTO order_drafts (doctor_account, doctor_did, patient_did, content_hash, payload_enc) VALUES ($1,$2,$3,$4,$5) RETURNING draft_id, expires_at',
    [me.id, me.did, b.patientDid, contentHash, encryptJson(draft)]))!;
  const options = await authenticationOptions(me.id, Uint8Array.from(Buffer.from(contentHash, "hex")));
  const summary = [
    { label: 'Patient', value: `${b.patient.name} · ${b.patient.ageBand}${b.patient.weightKg ? ` · ${b.patient.weightKg} kg` : ''}` },
    { label: 'Health ID', value: identity!.healthId },
    ...(b.medicine ? [
      { label: 'Medicine', value: `${b.medicine.generic} ${b.medicine.strength} ${b.medicine.form}` },
      { label: 'Dosage', value: b.medicine.dosage },
      { label: 'Quantity', value: `${b.medicine.quantityTotal} in total, max ${b.medicine.maxPerFill} per visit` },
      { label: 'Schedule', value: b.medicine.schedule },
    ] : []),
    ...(b.test ? [{ label: 'Tests', value: b.test.tests.join(', ') }] : []),
    ...(b.diagnosis ? [{ label: 'Diagnosis (never shared)', value: b.diagnosis }] : []),
  ];
  res.status(201).json({ draftId: row.draft_id, contentHash, contentHashShort: contentHash.slice(0, 8), issuedAt, issuerDid: me.did, summary, webauthnOptions: options, expiresAt: new Date(row.expires_at).toISOString() });
}));

ordersRouter.post('/api/orders', requireAuth('doctor'), ah(async (req, res) => {
  const b = parse(IssueOrderSchema, req.body);
  const me = req.account!;
  const d = await one<{ draft_id: string; doctor_account: string; content_hash: string; payload_enc: Buffer; used: boolean; expires_at: string }>('SELECT * FROM order_drafts WHERE draft_id = $1', [b.draftId]);
  if (!d || d.doctor_account !== me.id) fail(404, 'NOT_FOUND');
  if (d!.used) fail(409, 'DRAFT_ALREADY_USED');
  if (new Date(d!.expires_at).getTime() < Date.now()) fail(409, 'DRAFT_EXPIRED');
  const draft = decryptJson<Draft>(d!.payload_enc);
  // The passkey must have signed exactly this content hash, with a passkey bound to this doctor's DID.
  let assertion;
  try { assertion = await verifyAssertion(me.id, b.passkeyAssertion, challengeForHash(d!.content_hash), me.did); }
  catch (e) { if ((e as { code?: string }).code === 'PASSKEY_INVALID') fail(401, 'AUTHORISATION_MISMATCH'); throw e; }
  const lic = await licenceOf(me.did, 'doctor');
  if (!lic || lic.status !== 'active') fail(403, 'LICENCE_INACTIVE');
  // Re-compute: the stored draft must still hash to what the doctor approved.
  const { content_salt, ...hashClaims } = draft.claims;
  const recomputed = await orderContentHash({ issuerDid: me.did, holderDid: draft.patientDid, issuedAt: draft.claims.issued_at, salt: content_salt, claims: hashClaims as never });
  if (recomputed !== d!.content_hash) fail(409, 'AUTHORISATION_MISMATCH');
  await q('UPDATE order_drafts SET used = true WHERE draft_id = $1', [d!.draft_id]);

  const authz = (await one<{ id: string }>(
    `INSERT INTO doctor_authorisations (doctor_did, content_hash, webauthn_credential_id, authenticator_data, client_data_json, signature, licence_credential_id, licence_status_at_issue)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [me.did, d!.content_hash, assertion.credentialId, assertion.response.response.authenticatorData, assertion.response.response.clientDataJSON,
      assertion.response.response.signature, lic!.credential_id, lic!.status]))!;
  const claims = { ...draft.claims, content_hash: d!.content_hash, doctor_authz_id: authz.id };
  const validUntil = addDays(draft.validDays);
  const c = await sethu.issueCredential({ issuer_did: me.did, schema_id: SCHEMA_IDS.order, holder_did: draft.patientDid, claims, valid_until: endOfDay(validUntil) });
  const token = randomToken(16);
  const title = claims.order_type === 'medicine' ? `${claims.drug_generic} ${claims.strength}` : (claims.tests ?? []).join(', ');
  await q(`INSERT INTO orders (order_id_hash, order_id, credential_id, order_type, doctor_did, holder_did, content_hash, doctor_authz_id, verify_token_hash, verify_token_enc, title, schedule, quantity_total, quantity_left, max_per_fill, valid_until)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13,$14,$15)`,
    [sha256Hex(claims.order_id), claims.order_id, c.credential_id, claims.order_type, me.did, draft.patientDid, d!.content_hash, authz.id,
      sha256Hex(token), encrypt(token), title, claims.schedule ?? null, claims.quantity_total ?? null, claims.max_per_fill ?? null, validUntil]);
  await audit('order_issue', { credential: c.credential_id, authz: authz.id });
  res.status(201).json({
    orderId: claims.order_id, credentialId: c.credential_id, orderType: claims.order_type, contentHash: d!.content_hash, doctorAuthzId: authz.id,
    orderQr: encodeQr('ord', { v: 1, t: token }), verifyUrl: verifyWebUrl(config.VERIFY_WEB_URL, 'ord', { v: 1, t: token }),
  });
}));

ordersRouter.get('/api/orders', requireAuth('doctor'), ah(async (req, res) => {
  const rows = await q<OrderRow>(`SELECT *, to_char(valid_until, 'YYYY-MM-DD') AS valid_until FROM orders WHERE doctor_did = $1 ORDER BY created_at DESC LIMIT 200`, [req.account!.did]);
  res.json(rows.map((o): OrderSummary => ({
    orderId: o.order_id, orderType: o.order_type, title: o.title,
    ...(o.quantity_total !== null ? { quantityTotal: o.quantity_total, quantityLeft: o.quantity_left ?? 0 } : {}),
    status: orderStatus(o), createdAt: new Date(o.created_at).toISOString(),
  })));
}));

ordersRouter.post('/api/orders/:orderId/cancel', requireAuth('doctor'), ah(async (req, res) => {
  const b = parse(RevokeSchema, req.body);
  const o = await one<OrderRow>('SELECT * FROM orders WHERE order_id::text = $1', [String(req.params.orderId)]);
  if (!o || o.doctor_did !== req.account!.did) fail(404, 'NOT_FOUND');
  if (o!.status === 'cancelled' || o!.status === 'used_up') fail(409, 'ORDER_USED_UP', `This order is already ${o!.status.replace('_', ' ')}`);
  await revokeOrder(o!, 'cancelled_by_doctor', b.reasonText, req.account!.id);
  await q(`UPDATE orders SET status = 'cancelled' WHERE order_id_hash = $1`, [o!.order_id_hash]);
  res.status(204).end();
}));

ordersRouter.get('/api/doctor-authorisations/:authzId', requireAuth('doctor', 'regulator', 'patient'), ah(async (req, res) => {
  const a = await one<{ id: string; content_hash: string; doctor_did: string; authorised_at: string; webauthn_credential_id: string; authenticator_data: string; client_data_json: string; signature: string; public_key: Buffer; licence_credential_id: string; licence_status_at_issue: string }>(
    `SELECT d.*, w.public_key FROM doctor_authorisations d JOIN webauthn_credentials w ON w.credential_id = d.webauthn_credential_id WHERE d.id::text = $1`, [String(req.params.authzId)]);
  if (!a) fail(404, 'NOT_FOUND');
  const me = req.account!;
  if (me.role !== 'regulator') {
    const o = await one<{ holder_did: string }>('SELECT holder_did FROM orders WHERE doctor_authz_id = $1', [a!.id]);
    if (!(me.did === a!.doctor_did || o?.holder_did === me.did)) fail(403, 'FORBIDDEN');
  }
  res.json({
    id: a!.id, contentHash: a!.content_hash, doctorDid: a!.doctor_did, authorisedAt: new Date(a!.authorised_at).toISOString(),
    passkey: { credentialId: a!.webauthn_credential_id, authenticatorData: a!.authenticator_data, clientDataJSON: a!.client_data_json, signature: a!.signature, publicKey: a!.public_key.toString('base64url') },
    licenceCredentialId: a!.licence_credential_id, licenceStatusAtIssue: a!.licence_status_at_issue,
  });
}));

/** Public — behind the Order QR. Never returns the drug, tests, diagnosis or patient. */
ordersRouter.get('/api/order-verify/:orderToken', ah(async (req, res) => {
  const o = await one<OrderRow>(`SELECT *, to_char(valid_until, 'YYYY-MM-DD') AS valid_until FROM orders WHERE verify_token_hash = $1`, [sha256Hex(String(req.params.orderToken))]);
  if (!o) {
    res.json({ outcome: 'invalid', checks: [{ name: 'order_found', ok: false, detail: 'No MediTrust order has this QR' }] } satisfies OrderVerifyResult);
    return;
  }
  const { status: credStatus } = await sethu.getCredentialStatus(o.credential_id);
  const doc = await licenceCheck(o.doctor_did, 'doctor');
  const authz = await one<{ authorised_at: string }>('SELECT authorised_at FROM doctor_authorisations WHERE id = $1', [o.doctor_authz_id]);
  const passkeyOk = await doctorAuthorisationValid(o.doctor_authz_id, o.content_hash);
  const st = orderStatus(o);
  const checks = [
    { name: 'signature', ok: true, detail: 'Signed by the doctor\'s DID on Sethu' },
    { name: 'doctor_passkey', ok: passkeyOk },
    { name: 'doctor_licence_active', ok: doc.status === 'active', detail: `Licence ${doc.status}` },
    { name: 'revocation_status', ok: credStatus === 'active', detail: credStatus === 'active' ? undefined : `Order ${credStatus}` },
  ].map((c) => (c.detail === undefined ? { name: c.name, ok: c.ok } : c));
  const outcome: OrderVerifyResult['outcome'] = !passkeyOk ? 'authorisation_invalid'
    : st === 'cancelled' ? 'cancelled' : st === 'used_up' || credStatus === 'revoked' ? 'used_up' : st === 'expired' || credStatus === 'expired' ? 'expired'
    : doc.status !== 'active' ? 'doctor_licence_inactive' : 'valid';
  res.json({
    outcome, checks, orderType: o.order_type,
    doctor: { did: o.doctor_did, name: doc.holderName ?? 'Unknown', regNo: doc.licenceNo ?? '', authority: doc.authority ?? '', licenceStatus: doc.status, registerSource: doc.registerSource ?? '' },
    authorisation: { authorisedAt: new Date(authz!.authorised_at).toISOString(), contentHashShort: o.content_hash.slice(0, 8), passkeyVerified: passkeyOk },
    fill: { status: o.fills === 0 ? 'not_filled' : st === 'used_up' ? 'used_up' : 'partly_filled', fills: o.fills, ...(o.last_filled_at ? { lastFilledAt: new Date(o.last_filled_at).toISOString() } : {}) },
    validUntil: o.valid_until,
  } satisfies OrderVerifyResult);
}));
