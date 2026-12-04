/**
 * Fulfilment. Pharmacy dispenses against a verified medicine order (fill counter, revoke at zero)
 * and issues a receipt with batch numbers (T3). Lab issues a test report and closes the order.
 */
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { CreateTestReportSchema, DispenseSchema, SCHEMA_IDS } from '@meditrust/shared';
import { one, q, tx } from '../db';
import { audit } from '../audit';
import { requireAuth } from '../auth';
import { sethu } from '../sethu';
import { ah, fail, parse } from '../util/http';
import { b64u, encrypt } from '../util/crypto';
import { licenceOf, money, nowIso } from './common';
import { getRequest, resultOf } from './presentations';
import { revokeOrder, type OrderRow } from './orders';
import { storeFile } from './files';

async function verifiedRequest(requestId: string, accountId: string, purpose: 'dispense' | 'run-test') {
  const r = await getRequest(requestId);
  if (r.verifier_account !== accountId) fail(404, 'NOT_FOUND');
  if (r.purpose !== purpose) fail(400, 'WRONG_SCHEMA');
  if (r.used_at) fail(409, 'REQUEST_ALREADY_USED');
  const result = resultOf(r);
  if (r.status !== 'verified' || !result?.pass || !result.order) fail(409, 'VALIDATION_FAILED', 'This request has not been verified');
  return { r, result: result! };
}

export const fulfilmentRouter = Router();

fulfilmentRouter.post('/api/dispenses', requireAuth('pharmacist'), ah(async (req, res) => {
  const b = parse(DispenseSchema, req.body);
  const me = req.account!;
  const { r, result } = await verifiedRequest(b.requestId, me.id, 'dispense');
  const lic = await licenceOf(me.did, 'pharmacy');
  if (!lic || lic.status !== 'active') fail(403, 'VERIFIER_NOT_LICENSED');
  if (result.order!.prescriberReviewRequired && !b.pharmacistReviewedPrescriber) fail(409, 'PRESCRIBER_REVIEW_REQUIRED');
  const lineQty = b.lineItems.reduce((s, l) => s + l.qty, 0);
  if (lineQty !== b.quantity) fail(400, 'VALIDATION_FAILED', 'Line item quantities must add up to the quantity dispensed');

  // Every batch must be one this pharmacy received from the maker, and still active.
  const serials: string[] = [];
  for (const l of b.lineItems) {
    const d = await one<{ status: string; expiry_date: string }>(
      `SELECT b.status, to_char(b.expiry_date, 'YYYY-MM-DD') AS expiry_date FROM batch_dispatches d JOIN batches b ON b.batch_no = d.batch_no WHERE d.batch_no = $1 AND d.pharmacy_did = $2`, [l.batchNo, me.did]);
    if (!d) fail(409, 'BATCH_NOT_RECEIVED', `Batch ${l.batchNo} was not received from its manufacturer`);
    if (d!.status === 'recalled') fail(409, 'PACK_RECALLED', `Batch ${l.batchNo} is recalled`);
    if (d!.status === 'on_hold') fail(409, 'PACK_ON_HOLD', `Batch ${l.batchNo} is on quality hold`);
    if (new Date(`${d!.expiry_date}T23:59:59Z`).getTime() < Date.now()) fail(409, 'PACK_EXPIRED');
    for (const s of l.serials ?? []) { if (!s.startsWith(`${l.batchNo}-`)) fail(400, 'PACK_INVALID', `${s} is not from batch ${l.batchNo}`); serials.push(s); }
  }

  // Atomic counter: only one pharmacy can take the last units.
  const o = await tx(async (tq) => {
    const ord = (await tq<OrderRow>('SELECT * FROM orders WHERE order_id_hash = $1 FOR UPDATE', [r.order_id_hash]))[0];
    if (!ord || ord.order_type !== 'medicine') fail(409, 'WRONG_ORDER_TYPE');
    if (ord.status === 'cancelled') fail(409, 'ORDER_CANCELLED');
    if (b.quantity > (ord.max_per_fill ?? 0) || b.quantity > (ord.quantity_left ?? 0)) fail(409, 'QUANTITY_EXCEEDS_LIMIT', `At most ${Math.min(ord.max_per_fill ?? 0, ord.quantity_left ?? 0)} now`);
    const left = (ord.quantity_left ?? 0) - b.quantity;
    await tq(`UPDATE orders SET quantity_left = $2, fills = fills + 1, last_filled_at = now(), status = $3 WHERE order_id_hash = $1`,
      [ord.order_id_hash, left, left === 0 ? 'used_up' : 'partly_filled']);
    for (const s of serials) {
      const sold = await tq('SELECT 1 FROM pack_sales WHERE serial = $1', [s]);
      if (sold.length) fail(409, 'PACK_ALREADY_SOLD', `${s} was already sold`);
      await tq('INSERT INTO pack_sales (serial, batch_no, pharmacy_did, order_id_hash) VALUES ($1,$2,$3,$4)', [s, s.split('-')[0], me.did, ord.order_id_hash]);
    }
    await tq('UPDATE presentation_requests SET used_at = now() WHERE id = $1', [r.id]);
    return { ...ord, quantity_left: left };
  });

  try {
    const total = b.lineItems.reduce((s, l) => s + l.qty * Number(l.unitPrice), 0);
    const batchNos = [...new Set(b.lineItems.map((l) => l.batchNo))];
    const recordId = randomUUID();
    const claims: Record<string, unknown> = {
      record_id: recordId, record_type: 'receipt', issuer_name: lic!.holder_name, order_id: result.order!.orderId, issued_at: nowIso(),
      patient_name: String(result.disclosed.patient_name ?? 'Patient'),
      items: b.lineItems.map((l) => `${l.name} × ${l.qty} @ ₹${l.unitPrice} (batch ${l.batchNo})`),
      batch_nos: batchNos, total_amount: money(total), gst_amount: money((total * 5) / 105),
      ...(lic!.gstin ? { gstin: lic!.gstin } : {}),
    };
    const rc = await sethu.issueCredential({ issuer_did: me.did, schema_id: SCHEMA_IDS.record, holder_did: o.holder_did, claims });
    await q(`INSERT INTO records (credential_id, record_id, record_type, issuer_did, holder_did, order_id_hash, batch_nos, total_amount) VALUES ($1,$2,'receipt',$3,$4,$5,$6,$7)`,
      [rc.credential_id, recordId, me.did, o.holder_did, o.order_id_hash, batchNos, money(total)]);
    const d = (await one<{ id: string }>(
      `INSERT INTO dispenses (order_id_hash, pharmacy_did, quantity, pack_serials, batch_nos, receipt_credential_id, pharmacist_reviewed) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [o.order_id_hash, me.did, b.quantity, serials, batchNos, rc.credential_id, !!b.pharmacistReviewedPrescriber]))!;
    let orderRevoked = false;
    if (o.quantity_left === 0) { await revokeOrder(o, 'used_up', 'All units dispensed', me.id); orderRevoked = true; }
    await audit('dispense', { dispense: d.id, receipt: rc.credential_id, qty: b.quantity });
    res.status(201).json({ dispenseId: d.id, quantityLeft: o.quantity_left ?? 0, orderRevoked, receiptCredentialId: rc.credential_id, batchNos });
  } catch (e) {
    // Undo the counter and pack sales if Sethu failed, so the patient can retry.
    await tx(async (tq) => {
      await tq(`UPDATE orders SET quantity_left = quantity_left + $2, fills = GREATEST(fills - 1, 0), status = CASE WHEN fills - 1 <= 0 THEN 'issued' ELSE 'partly_filled' END WHERE order_id_hash = $1`, [o.order_id_hash, b.quantity]);
      if (serials.length) await tq('DELETE FROM pack_sales WHERE serial = ANY($1)', [serials]);
      await tq('UPDATE presentation_requests SET used_at = NULL WHERE id = $1', [r.id]);
    });
    throw e;
  }
}));

fulfilmentRouter.post('/api/test-reports', requireAuth('lab'), ah(async (req, res) => {
  const b = parse(CreateTestReportSchema, req.body);
  const me = req.account!;
  const { r, result } = await verifiedRequest(b.requestId, me.id, 'run-test');
  const lic = await licenceOf(me.did, 'lab');
  if (!lic || lic.status !== 'active') fail(403, 'VERIFIER_NOT_LICENSED');
  const o = await one<OrderRow>('SELECT * FROM orders WHERE order_id_hash = $1', [r.order_id_hash]);
  if (!o || o.order_type !== 'test') fail(409, 'WRONG_ORDER_TYPE');
  if (o!.status === 'used_up' || o!.status === 'cancelled') fail(409, 'ORDER_USED_UP');
  await q(`UPDATE orders SET status = 'used_up', fills = fills + 1, last_filled_at = now() WHERE order_id_hash = $1`, [o!.order_id_hash]);
  await q('UPDATE presentation_requests SET used_at = now() WHERE id = $1', [r.id]);

  let file: { ref: string; sha256: string; key: Buffer } | undefined;
  if (b.reportBase64) file = await storeFile(o!.holder_did, 'application/pdf', Buffer.from(b.reportBase64.replace(/^data:[^,]+,/, ''), 'base64'));
  const recordId = randomUUID();
  const claims: Record<string, unknown> = {
    record_id: recordId, record_type: 'test_report', issuer_name: lic!.holder_name, order_id: result.order!.orderId, issued_at: nowIso(),
    patient_name: String(result.disclosed.patient_name ?? 'Patient'), tests: b.tests, result_summary: b.resultSummary,
    ...(file ? { report_ref: file.ref, report_sha256: file.sha256 } : {}),
    ...(b.totalAmount ? { total_amount: b.totalAmount } : {}), ...(b.gstAmount ? { gst_amount: b.gstAmount } : {}),
    ...(lic!.gstin ? { gstin: lic!.gstin } : {}),
  };
  const rc = await sethu.issueCredential({ issuer_did: me.did, schema_id: SCHEMA_IDS.record, holder_did: o!.holder_did, claims });
  await q(`INSERT INTO records (credential_id, record_id, record_type, issuer_did, holder_did, order_id_hash, total_amount, report_ref, report_key_enc) VALUES ($1,$2,'test_report',$3,$4,$5,$6,$7,$8)`,
    [rc.credential_id, recordId, me.did, o!.holder_did, o!.order_id_hash, b.totalAmount ?? null, file?.ref ?? null, file ? encrypt(b64u(file.key)) : null]);
  await revokeOrder(o!, 'used_up', 'Test report issued', me.id);
  await audit('test_report', { record: rc.credential_id });
  res.status(201).json({ recordId, credentialId: rc.credential_id, orderRevoked: true, ...(file ? { reportRef: file.ref } : {}) });
}));
