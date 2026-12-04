/** Records an organisation issued (lab reports, receipts, invoices), with live status. */
import { Router } from 'express';
import { one, q } from '../db';
import { requireAuth } from '../auth';
import { sethu } from '../sethu';
import { decodeCredential } from '../sethu/sdjwt';
import { decrypt, recordIdFromToken, recordToken } from '../util/crypto';
import { config } from '../config';
import { encodeQr, verifyWebUrl, type RecordVerifyResult } from '@meditrust/shared';
import { ah, fail } from '../util/http';
import { licenceOf, money, nameOfDid } from './common';

/** The Record Verification QR printed on a lab report, receipt or invoice. */
export function recordQrOf(credentialId: string) {
  const t = recordToken(credentialId);
  return { recordQr: encodeQr('rec', { v: 1, t }), verifyUrl: verifyWebUrl(config.VERIFY_WEB_URL, 'rec', { v: 1, t }) };
}

export const recordsRouter = Router();
recordsRouter.get('/api/records/issued', requireAuth('lab', 'pharmacist', 'manufacturer'), ah(async (req, res) => {
  const rows = await q<{ credential_id: string; record_id: string; record_type: string; total_amount: string | null; batch_nos: string[]; created_at: string }>(
    'SELECT * FROM records WHERE issuer_did = $1 ORDER BY created_at DESC LIMIT 200', [req.account!.did]);
  const out = [];
  for (const r of rows) {
    const { status } = await sethu.getCredentialStatus(r.credential_id).catch(() => ({ status: 'active' as const }));
    out.push({ credentialId: r.credential_id, recordId: r.record_id, recordType: r.record_type, status, batchNos: r.batch_nos,
      ...(r.total_amount ? { totalAmount: r.total_amount } : {}), createdAt: new Date(r.created_at).toISOString() });
  }
  res.json(out);
}));

/** A manufacturer's invoice, laid out for printing. Only the issuer or the receiving pharmacy may read it. */
recordsRouter.get('/api/invoices/:credentialId', requireAuth('manufacturer', 'pharmacist'), ah(async (req, res) => {
  const id = String(req.params.credentialId);
  const me = req.account!;
  const d = await one<{ dispatch_id: string; batch_no: string; pharmacy_did: string; invoice_credential_id: string; quantity: number; unit_price: string;
    total_amount: string; dispatched_at: string; manufacturer_did: string; brand: string; generic: string; strength: string | null; expiry_date: string; record_id: string }>(
    `SELECT d.*, b.manufacturer_did, b.brand, b.generic, b.strength, to_char(b.expiry_date, 'YYYY-MM-DD') AS expiry_date, r.record_id
       FROM batch_dispatches d JOIN batches b ON b.batch_no = d.batch_no JOIN records r ON r.credential_id = d.invoice_credential_id
      WHERE d.invoice_credential_id = $1`, [id]);
  if (!d) fail(404, 'NOT_FOUND');
  if (me.did !== d!.manufacturer_did && me.did !== d!.pharmacy_did) fail(403, 'FORBIDDEN');
  const party = async (did: string, type: 'manufacturer' | 'pharmacy') => {
    const l = await licenceOf(did, type);
    return { name: l?.holder_name ?? (await nameOfDid(did)), did, ...(l?.licence_no ? { licenceNo: l.licence_no } : {}),
      ...(l?.gstin ? { gstin: l.gstin } : {}), ...(l?.address ? { address: l.address } : {}) };
  };
  const { status } = await sethu.getCredentialStatus(id).catch(() => ({ status: 'active' as const }));
  const change = status === 'active' ? undefined
    : await one<{ reason_text: string | null; reason_code: string }>('SELECT reason_text, reason_code FROM status_changes WHERE credential_id = $1 ORDER BY at DESC LIMIT 1', [id]);
  const subtotal = d!.quantity * Number(d!.unit_price);
  const gst = Math.round(subtotal * 5) / 100;
  res.json({
    credentialId: id, invoiceNo: `INV-${d!.record_id.replace(/-/g, '').slice(0, 10).toUpperCase()}`, dispatchId: d!.dispatch_id,
    issuedAt: new Date(d!.dispatched_at).toISOString(), status, ...(change ? { statusReason: change.reason_text || change.reason_code.replace(/_/g, ' ') } : {}),
    seller: await party(d!.manufacturer_did, 'manufacturer'), buyer: await party(d!.pharmacy_did, 'pharmacy'),
    lines: [{ description: `${d!.brand} (${d!.generic}${d!.strength ? ` ${d!.strength}` : ''})`, batchNo: d!.batch_no, expiryDate: d!.expiry_date,
      quantity: d!.quantity, unitPrice: d!.unit_price, amount: money(subtotal) }],
    subtotal: money(subtotal), gstRatePercent: '5', gstAmount: money(gst), total: d!.total_amount, ...recordQrOf(id),
  });
}));

/** One record this organisation issued, in full: what it says, its live status and (lab reports) the file key. */
recordsRouter.get('/api/records/issued/:credentialId', requireAuth('lab', 'pharmacist', 'manufacturer'), ah(async (req, res) => {
  const id = String(req.params.credentialId);
  const r = await one<{ credential_id: string; record_id: string; record_type: string; issuer_did: string; holder_did: string; report_ref: string | null; report_key_enc: Buffer | null; created_at: string }>(
    'SELECT * FROM records WHERE credential_id = $1', [id]);
  if (!r) fail(404, 'NOT_FOUND');
  if (r!.issuer_did !== req.account!.did) fail(403, 'FORBIDDEN');
  const dec = decodeCredential((await sethu.getCredential(id)).credential);
  const claims = Object.fromEntries(Object.entries(dec.claims).filter(([k]) => !k.endsWith('_salt')));
  const { status } = await sethu.getCredentialStatus(id).catch(() => ({ status: 'active' as const }));
  const change = status === 'active' ? undefined
    : await one<{ reason_text: string | null; reason_code: string }>('SELECT reason_text, reason_code FROM status_changes WHERE credential_id = $1 ORDER BY at DESC LIMIT 1', [id]);
  res.json({
    credentialId: id, recordId: r!.record_id, recordType: r!.record_type, status, ...(change ? { statusReason: change.reason_text || change.reason_code.replace(/_/g, ' ') } : {}),
    issuedAt: String(claims.issued_at ?? new Date(r!.created_at).toISOString()), issuerName: String(claims.issuer_name ?? ''), holderDid: r!.holder_did, claims, ...recordQrOf(id),
    ...(r!.report_ref && r!.report_key_enc && claims.report_sha256 ? { report: { ref: r!.report_ref, sha256: String(claims.report_sha256), key: decrypt(r!.report_key_enc).toString('utf8') } } : {}),
  });
}));

const inr = (v: unknown) => `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const asList = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);

/** Public — behind the Record QR. Shows what the page should say, so a doctor or pharmacy can compare it with the paper. */
recordsRouter.get('/api/record-verify/:token', ah(async (req, res) => {
  const id = recordIdFromToken(String(req.params.token));
  const r = id ? await one<{ credential_id: string; record_id: string; record_type: 'test_report' | 'receipt' | 'invoice'; issuer_did: string; created_at: string }>(
    'SELECT credential_id, record_id, record_type, issuer_did, created_at FROM records WHERE credential_id = $1', [id]) : undefined;
  if (!r) {
    res.json({ outcome: 'invalid', checks: [{ name: 'record_found', ok: false, detail: 'No MediTrust record has this QR' }] } satisfies RecordVerifyResult);
    return;
  }
  const claims = decodeCredential((await sethu.getCredential(r.credential_id)).credential).claims;
  const { status } = await sethu.getCredentialStatus(r.credential_id).catch(() => ({ status: 'active' as const }));
  const change = status === 'active' ? undefined
    : await one<{ reason_text: string | null; reason_code: string }>('SELECT reason_text, reason_code FROM status_changes WHERE credential_id = $1 ORDER BY at DESC LIMIT 1', [r.credential_id]);
  const lic = await licenceOf(r.issuer_did);
  const licOk = lic?.status === 'active';
  const details: { label: string; value: string }[] = [];
  const add = (label: string, v: unknown) => { if (v != null && String(v).trim()) details.push({ label, value: String(v) }); };
  add(r.record_type === 'invoice' ? 'Bill to' : 'Patient', claims.patient_name ?? claims.buyer_name);
  if (r.record_type === 'test_report') { add('Tests', asList(claims.tests).join(', ')); add('Result summary', claims.result_summary); add('Report PDF', claims.report_sha256 ? 'Attached — fingerprint below' : undefined); }
  if (asList(claims.items).length) add('Items', asList(claims.items).join(', '));
  if (asList(claims.batch_nos).length) add('Batch', asList(claims.batch_nos).join(', '));
  if (claims.total_amount != null) add(r.record_type === 'test_report' ? 'Bill total' : 'Total', inr(claims.total_amount));
  const checks = [
    { name: 'signature', ok: true, detail: 'Signed by the issuer\'s DID on Sethu' },
    { name: 'issuer_licensed', ok: licOk, detail: `Licence ${lic?.status ?? 'not found'}` },
    { name: 'revocation_status', ok: status === 'active', ...(status === 'active' ? {} : { detail: status === 'revoked' ? 'Withdrawn by the issuer' : `Record ${status}` }) },
  ];
  const outcome: RecordVerifyResult['outcome'] = status === 'revoked' ? 'withdrawn' : status !== 'active' ? 'under_review' : !licOk ? 'issuer_licence_inactive' : 'valid';
  res.json({
    outcome, checks, recordType: r.record_type, recordNo: r.record_id.replace(/-/g, '').slice(0, 10).toUpperCase(),
    issuedAt: String(claims.issued_at ?? new Date(r.created_at).toISOString()),
    ...(change ? { statusReason: change.reason_text || change.reason_code.replace(/_/g, ' ') } : {}),
    issuer: { did: r.issuer_did, name: lic?.holder_name ?? (await nameOfDid(r.issuer_did)), ...(lic?.licence_no ? { licenceNo: lic.licence_no } : {}), licenceStatus: (lic?.status ?? 'unknown') as NonNullable<RecordVerifyResult['issuer']>['licenceStatus'] },
    details, ...(claims.report_sha256 ? { reportSha256: String(claims.report_sha256) } : {}),
  } satisfies RecordVerifyResult);
}));
