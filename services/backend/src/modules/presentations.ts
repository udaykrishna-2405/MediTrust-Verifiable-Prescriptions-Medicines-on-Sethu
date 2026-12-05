/**
 * Presentation broker. A verifier (doctor, lab, pharmacy) asks; the patient approves in the vault;
 * the backend creates the presentation on Sethu (holder = patient DID, fresh nonce, audience =
 * verifier DID), verifies it on Sethu, then applies MediTrust's own rules.
 */
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import {
  CreatePresentationRequestSchema, DISCLOSURE, RespondPresentationSchema, encodeQr, isDisclosureAllowed,
  type Check, type PresentationRequest, type Purpose, type VerificationResult,
} from '@meditrust/shared';
import { config } from '../config';
import { one, q } from '../db';
import { requireAuth, displayName, type Account } from '../auth';
import { sethu, decodeCredential } from '../sethu';
import { ah, fail, parse } from '../util/http';
import { approvalSeal, decryptJson, encryptJson, randomToken, recordIdFromToken, sha256Hex, decrypt } from '../util/crypto';
import { licenceCheck, licenceOf, nameOfDid } from './common';

const LICENCE_TYPE_FOR_ROLE: Record<string, 'doctor' | 'lab' | 'pharmacy' | 'manufacturer' | undefined> = {
  doctor: 'doctor', lab: 'lab', pharmacist: 'pharmacy', manufacturer: 'manufacturer',
};
/** Claims never returned to a verifier, whatever the patient chose. */
const NEVER_SHOWN = new Set(['content_salt']);

export interface RequestRow {
  id: string; purpose: Purpose; audience: string; nonce: string; verifier_account: string; holder_did: string | null;
  order_id_hash: string | null; status: string; result_enc: Buffer | null; used_at: string | null; created_at: string; expires_at: string;
}

export async function getRequest(id: string): Promise<RequestRow> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) fail(404, 'NOT_FOUND');
  const r = await one<RequestRow>('SELECT * FROM presentation_requests WHERE id = $1', [id]);
  if (!r) fail(404, 'NOT_FOUND');
  if (r!.status === 'pending' && new Date(r!.expires_at).getTime() < Date.now()) {
    await q(`UPDATE presentation_requests SET status = 'expired' WHERE id = $1`, [id]);
    r!.status = 'expired';
  }
  return r!;
}
export const resultOf = (r: RequestRow): VerificationResult | undefined => (r.result_enc ? decryptJson<VerificationResult>(r.result_enc) : undefined);

async function view(r: RequestRow, includeResult: boolean, qr?: string): Promise<PresentationRequest> {
  const verifier = (await one<Account>('SELECT * FROM accounts WHERE id = $1', [r.verifier_account]))!;
  const type = LICENCE_TYPE_FOR_ROLE[verifier.role];
  const lic = type ? await licenceCheck(verifier.did, type) : undefined;
  const rule = DISCLOSURE[r.purpose];
  const result = includeResult ? resultOf(r) : undefined;
  let order: PresentationRequest['order'];
  if (r.order_id_hash) {
    const o = await one<{ order_type: 'medicine' | 'test'; status: string; title: string; quantity_total: number | null; quantity_left: number | null; doctor_did: string; valid_until: string }>(
      `SELECT order_type, status, title, quantity_total, quantity_left, doctor_did, to_char(valid_until, 'YYYY-MM-DD') AS valid_until FROM orders WHERE order_id_hash = $1`, [r.order_id_hash]);
    if (o) {
      const expired = o.status !== 'used_up' && o.status !== 'cancelled' && new Date(`${o.valid_until}T23:59:59Z`).getTime() < Date.now();
      order = { orderType: o.order_type, state: expired ? 'expired' : o.status, title: o.title, doctorName: await nameOfDid(o.doctor_did),
        ...(o.quantity_total != null ? { quantityTotal: o.quantity_total, quantityLeft: o.quantity_left ?? 0 } : {}) };
    }
  }
  return {
    requestId: r.id, purpose: r.purpose, audience: r.audience, nonce: r.nonce, ...(order ? { order } : {}),
    requestedClaims: [...rule.disclose], acceptedSchemas: [rule.schemaId],
    verifier: { name: verifier.org_name ?? displayName(verifier), did: verifier.did, role: verifier.role,
      licence: { type: type ?? 'none', status: lic ? lic.status : 'none' } },
    status: r.status as PresentationRequest['status'], expiresAt: new Date(r.expires_at).toISOString(),
    ...(qr ? { qr } : {}), ...(result ? { result } : {}),
  };
}

/** Re-verifies the doctor's sealed approval of an order's content hash (tamper-evident under SERVER_SECRET). */
export async function doctorAuthorisationValid(authzId: string, contentHash: string): Promise<boolean> {
  const a = await one<{ id: string; doctor_did: string; content_hash: string; authorised_at: Date; approval_seal: string | null }>(
    'SELECT id, doctor_did, content_hash, authorised_at, approval_seal FROM doctor_authorisations WHERE id = $1', [authzId]);
  if (!a?.approval_seal || a.content_hash !== contentHash) return false;
  const expected = approvalSeal([a.id, a.doctor_did, a.content_hash, new Date(a.authorised_at).toISOString()]);
  return timingSafeEqual(Buffer.from(expected), Buffer.from(a.approval_seal));
}

export const presentationsRouter = Router();

presentationsRouter.post('/api/presentation-requests', requireAuth('doctor', 'lab', 'pharmacist'), ah(async (req, res) => {
  const b = parse(CreatePresentationRequestSchema, req.body);
  const me = req.account!;
  const rule = DISCLOSURE[b.purpose];
  const roleForRule = me.role === 'pharmacist' ? 'pharmacist' : me.role;
  if (!rule.verifierRoles.includes(roleForRule)) fail(403, 'FORBIDDEN', 'Your role cannot ask for this');
  let holderDid: string | null = null;
  let orderIdHash: string | null = null;
  let recordCredentialId: string | null = null;
  if (b.recordToken) {
    if (b.purpose !== 'report-to-doctor') fail(400, 'VALIDATION_FAILED', 'A Record QR is only used to ask for a report');
    const id = recordIdFromToken(b.recordToken);
    const rec = id ? await one<{ holder_did: string }>('SELECT holder_did FROM records WHERE credential_id = $1', [id]) : undefined;
    if (!rec) fail(404, 'NOT_FOUND', 'This QR is not a MediTrust record');
    holderDid = rec!.holder_did; recordCredentialId = id;
  } else if (b.orderToken) {
    const o = await one<{ holder_did: string; order_id_hash: string; order_type: string; status: string; valid_until: string; last_filled_at: string | null }>(
      'SELECT holder_did, order_id_hash, order_type, status, valid_until, last_filled_at FROM orders WHERE verify_token_hash = $1', [sha256Hex(b.orderToken)]);
    if (!o) fail(404, 'ORDER_TOKEN_INVALID');
    // Refuse a closed order at scan time, before the patient is asked for anything.
    const wantType = b.purpose === 'dispense' ? 'medicine' : b.purpose === 'run-test' ? 'test' : null;
    if (wantType && o!.order_type !== wantType) fail(409, 'WRONG_ORDER_TYPE', wantType === 'test' ? 'This is a medicine prescription — it goes to a pharmacy, not a lab' : 'This is a test order — it goes to a lab, not a pharmacy');
    if (o!.status === 'cancelled') fail(409, 'ORDER_CANCELLED');
    if (o!.status === 'used_up') {
      const when = o!.last_filled_at ? ` on ${new Date(o!.last_filled_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}` : '';
      if (o!.order_type === 'test') fail(409, 'TEST_ALREADY_REPORTED', `This test order is already completed — the lab report was issued${when}`);
      fail(409, 'ORDER_USED_UP', `This prescription is used up — the last medicine was given${when}`);
    }
    if (new Date(`${String(o!.valid_until).slice(0, 10)}T23:59:59Z`).getTime() < Date.now()) fail(409, 'ORDER_EXPIRED');
    holderDid = o!.holder_did; orderIdHash = o!.order_id_hash;
  } else if (b.patientDid) {
    if (!(await one("SELECT 1 FROM accounts WHERE did = $1 AND role = 'patient'", [b.patientDid]))) fail(404, 'NOT_FOUND', 'Unknown patient QR');
    holderDid = b.patientDid;
  }
  const ttl = holderDid ? 300 : 120;
  // One open request per verifier, patient and purpose: a newer one (double tap, re-scan, a
  // re-rendered screen) closes the older pending one so the patient never sees a stale duplicate.
  if (holderDid) {
    await q(`UPDATE presentation_requests SET status = 'expired', expires_at = now()
             WHERE verifier_account = $1 AND holder_did = $2 AND purpose = $3 AND status = 'pending'`, [me.id, holderDid, b.purpose]);
  }
  const r = (await one<RequestRow>(
    `INSERT INTO presentation_requests (id, purpose, audience, nonce, verifier_account, holder_did, order_id_hash, expires_at, record_credential_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7, now() + make_interval(secs => $8), $9) RETURNING *`,
    [randomUUID(), b.purpose, me.did, randomToken(16), me.id, holderDid, orderIdHash, ttl, recordCredentialId]))!;
  res.status(201).json(await view(r, false, encodeQr('req', { v: 1, rid: r.id, api: config.PUBLIC_API_URL })));
}));

presentationsRouter.get('/api/presentation-requests/:requestId', requireAuth(), ah(async (req, res) => {
  const r = await getRequest(String(req.params.requestId));
  const me = req.account!;
  const isVerifier = r.verifier_account === me.id;
  if (!isVerifier && !(me.role === 'patient' && (!r.holder_did || r.holder_did === me.did))) fail(403, 'FORBIDDEN');
  res.json(await view(r, isVerifier));
}));

presentationsRouter.post('/api/presentation-requests/:requestId/respond', requireAuth('patient'), ah(async (req, res) => {
  const b = parse(RespondPresentationSchema, req.body);
  const me = req.account!;
  const r = await getRequest(String(req.params.requestId));
  if (r.status === 'expired') fail(410, 'REQUEST_EXPIRED');
  if (r.status !== 'pending') fail(409, 'REQUEST_ALREADY_USED');
  if (r.holder_did && r.holder_did !== me.did) fail(403, 'FORBIDDEN');
  const rule = DISCLOSURE[r.purpose];
  const disclose = b.disclose.filter((c) => !NEVER_SHOWN.has(c));
  if (!isDisclosureAllowed(r.purpose, disclose)) fail(400, 'DISCLOSURE_NOT_ALLOWED');

  // The credential must be the patient's own and of the kind asked for.
  const cred = await sethu.getCredential(b.credentialId);
  const dec = decodeCredential(cred.credential);
  if (dec.holder !== me.did) fail(403, 'FORBIDDEN', 'This credential is not yours');
  if (dec.schemaId !== rule.schemaId) fail(400, 'WRONG_SCHEMA');

  // Refuse before sharing anything if the verifier is not licensed (patient protection).
  const verifier = (await one<Account>('SELECT * FROM accounts WHERE id = $1', [r.verifier_account]))!;
  const vType = LICENCE_TYPE_FOR_ROLE[verifier.role];
  const vLic = vType ? await licenceOf(verifier.did, vType) : undefined;
  const checks: Check[] = [];
  const fin = async (pass: boolean, result: Omit<VerificationResult, 'pass' | 'checks'>, errorCode?: string) => {
    // A verified lab report shared with a doctor: hand over the file key so the doctor can open the PDF.
    if (pass && r.purpose === 'report-to-doctor' && result.disclosed.report_ref) {
      const rec = await one<{ report_ref: string | null; report_key_enc: Buffer | null }>('SELECT report_ref, report_key_enc FROM records WHERE credential_id = $1', [b.credentialId]);
      if (rec?.report_ref === result.disclosed.report_ref && rec.report_key_enc && result.disclosed.report_sha256) {
        result = { ...result, report: { ref: rec.report_ref, sha256: String(result.disclosed.report_sha256), key: decrypt(rec.report_key_enc).toString('utf8') } };
      }
    }
    const full: VerificationResult = { pass, checks, ...result, ...(errorCode ? { errorCode } : {}) };
    await q('UPDATE presentation_requests SET status = $2, result_enc = $3 WHERE id = $1', [r.id, pass ? 'verified' : 'failed', encryptJson(full)]);
    res.json({ status: pass ? 'verified' : 'failed', ...(errorCode ? { errorCode } : {}) });
  };
  const issuerName = dec.issuer ? await nameOfDid(dec.issuer) : 'Unknown';
  const base = { disclosed: {}, schemaId: dec.schemaId ?? '', credentialId: b.credentialId, issuer: { did: dec.issuer ?? '', name: issuerName, licenceStatus: 'unknown' as const } };
  if (vType && vLic?.status !== 'active') {
    checks.push({ name: 'verifier_licensed', ok: false, detail: `${verifier.org_name ?? displayName(verifier)} has no active licence` });
    return fin(false, base, 'VERIFIER_NOT_LICENSED');
  }
  checks.push({ name: 'verifier_licensed', ok: true });

  // Sethu: create the presentation and verify it (nonce + audience bound).
  const { presentation } = await sethu.createPresentation({ credential_id: b.credentialId, holder_did: me.did, disclose, nonce: r.nonce, audience: r.audience });
  const report = await sethu.verify({ credential: presentation, nonce: r.nonce, audience: r.audience });
  checks.push(...report.checks.map((c) => ({ name: c.name, ok: c.ok, ...(c.detail ? { detail: c.detail } : {}) })));
  checks.push({ name: 'nonce', ok: true }, { name: 'audience', ok: true });
  checks.push({ name: 'disclosure_allowed', ok: true });
  const disclosed = Object.fromEntries(Object.entries(report.claims).filter(([k]) => !NEVER_SHOWN.has(k)));
  const issuerLicType = r.purpose === 'dispense' || r.purpose === 'run-test' ? 'doctor' : r.purpose === 'report-to-doctor' ? undefined : undefined;
  const issuerLic = dec.issuer ? await licenceCheck(dec.issuer, issuerLicType) : undefined;
  const result: Omit<VerificationResult, 'pass' | 'checks'> = {
    disclosed, schemaId: report.schema_id ?? dec.schemaId ?? '', credentialId: b.credentialId,
    issuer: { did: dec.issuer ?? '', name: issuerName, licenceStatus: dec.schemaId === rule.schemaId && r.purpose === 'patient-identity' ? 'active' : (issuerLic?.status ?? 'unknown') },
  };
  let pass = report.valid;
  let errorCode: string | undefined;
  const failWith = (code: string) => { pass = false; errorCode ??= code; };
  if (!report.valid) errorCode = report.checks.find((c) => !c.ok)?.name === 'revocation_status' ? 'ORDER_REVOKED' : 'SETHU_REJECTED';

  if (r.purpose === 'dispense' || r.purpose === 'run-test') {
    const orderId = String(report.claims.order_id ?? '');
    const o = await one<{ order_id_hash: string; order_type: string; quantity_total: number | null; quantity_left: number | null; max_per_fill: number | null; doctor_authz_id: string; content_hash: string; doctor_did: string; schedule: string | null; status: string; valid_until: string }>(
      'SELECT * FROM orders WHERE order_id = $1', [orderId]);
    if (!o) { checks.push({ name: 'schema_matches', ok: false, detail: 'unknown order' }); failWith('ORDER_TOKEN_INVALID'); return fin(false, result, errorCode); }
    if (r.order_id_hash && r.order_id_hash !== o.order_id_hash) { checks.push({ name: 'schema_matches', ok: false, detail: 'a different order than the scanned QR' }); failWith('WRONG_SCHEMA'); }
    const wantType = r.purpose === 'dispense' ? 'medicine' : 'test';
    const typeOk = o.order_type === wantType;
    checks.push({ name: 'schema_matches', ok: typeOk, ...(typeOk ? {} : { detail: `this is a ${o.order_type} order` }) });
    if (!typeOk) failWith('WRONG_ORDER_TYPE');
    const left = o.order_type === 'medicine' ? (o.quantity_left ?? 0) : (o.status === 'used_up' ? 0 : 1);
    const fillsOk = left > 0 && o.status !== 'cancelled';
    if (o.order_type === 'medicine') checks.push({ name: 'fills_left', ok: fillsOk, detail: `${left} of ${o.quantity_total} left` });
    else checks.push({ name: 'test_open', ok: fillsOk, detail: fillsOk ? 'not yet reported' : o.status === 'cancelled' ? 'cancelled by the doctor' : 'the report was already issued' });
    // The order's own state explains a failure better than Sethu's generic "revoked" (used-up orders are revoked too).
    if (!fillsOk) { pass = false; errorCode = o.status === 'cancelled' ? 'ORDER_CANCELLED' : o.order_type === 'test' ? 'TEST_ALREADY_REPORTED' : 'ORDER_USED_UP'; }
    const contentOk = report.claims.content_hash === o.content_hash;
    const approvalOk = contentOk && (await doctorAuthorisationValid(o.doctor_authz_id, o.content_hash));
    checks.push({ name: 'doctor_approval', ok: approvalOk });
    if (!approvalOk) failWith('AUTHORISATION_MISMATCH');
    const docLic = await licenceCheck(o.doctor_did, 'doctor');
    let review = false;
    if (docLic.status === 'active') checks.push({ name: 'doctor_licence_active', ok: true });
    else if (o.schedule === 'H1' || o.schedule === 'X') { checks.push({ name: 'doctor_licence_active', ok: false, detail: `licence ${docLic.status}; ${o.schedule} drugs blocked` }); failWith('PRESCRIBER_LICENCE_BLOCKS_SCHEDULE'); }
    else { review = true; checks.push({ name: 'doctor_licence_active', ok: true, detail: `licence ${docLic.status} — pharmacist review required` }); }
    result.issuer.licenceStatus = docLic.status;
    result.order = {
      orderId, orderType: o.order_type as 'medicine' | 'test',
      ...(o.quantity_total !== null ? { quantityTotal: o.quantity_total, quantityLeft: o.quantity_left ?? 0, maxPerFill: o.max_per_fill ?? 0 } : {}),
      doctorAuthorisationValid: approvalOk, doctorLicenceStatus: docLic.status, prescriberReviewRequired: review,
    };
    if (pass) await q('UPDATE presentation_requests SET order_id_hash = $2 WHERE id = $1', [r.id, o.order_id_hash]);
  }

  if (r.purpose === 'patient-identity') {
    const hid = await one<{ health_id: string }>('SELECT health_id FROM health_ids WHERE credential_id = $1', [b.credentialId]);
    const idOk = !!hid && hid.health_id === report.claims.health_id;
    checks.push({ name: 'schema_matches', ok: idOk, ...(idOk ? {} : { detail: 'not a MediTrust health ID card' }) });
    if (!idOk) failWith('WRONG_SCHEMA');
    result.identity = { patientDid: me.did, healthId: String(report.claims.health_id ?? ''), holderName: String(report.claims.holder_name ?? '') };
  }

  return fin(pass, result, pass ? undefined : errorCode);
}));
