/**
 * T4 · Medicine batches. The manufacturer creates a batch (pack serials, Merkle root, Sethu asset),
 * checks the pharmacy's licence and dispatches: a lot asset transferred to the pharmacy, a batch
 * credential and an invoice (T3) issued to it. Recall = revoke, hold = suspend, release = reinstate.
 */
import { Router } from 'express';
import {
  CreateBatchSchema, CreateRecallSchema, DispatchBatchSchema, PackVerifySchema, SCHEMA_IDS, StockReturnSchema,
  buildTree, decodeQr, encodeQr, leafHash, proofFor, rootOf, serialFor, verifyProof, verifyWebUrl,
  type BatchHistoryEvent, type BatchInfo, type PackPayload, type PackVerifyResult, type Recall,
} from '@meditrust/shared';
import { config } from '../config';
import { one, q } from '../db';
import { audit } from '../audit';
import { optionalAuth, requireAuth } from '../auth';
import { sethu } from '../sethu';
import { ah, fail, parse } from '../util/http';
import { canonical, sha256Hex } from '../util/crypto';
import { endOfDay, licenceCheck, licenceOf, logStatusChange, money, nameOfDid, nowIso } from './common';
import { randomUUID } from 'node:crypto';

interface BatchRow {
  batch_no: string; asset_id: string; metadata_hash: string; media_hash: string; merkle_root: string; manufacturer_did: string; manufacturer_name: string;
  mfg_licence_no: string; brand: string; generic: string; strength: string | null; formulation_version: string; mfg_date: string; expiry_date: string;
  pack_count: number; status: 'active' | 'on_hold' | 'recalled'; created_at?: string;
}
const BATCH_SQL = `SELECT *, to_char(mfg_date, 'YYYY-MM-DD') AS mfg_date, to_char(expiry_date, 'YYYY-MM-DD') AS expiry_date FROM batches`;
const batchOf = (no: string) => one<BatchRow>(`${BATCH_SQL} WHERE batch_no = $1`, [no]);
const toInfo = (b: BatchRow): BatchInfo => ({
  batchNo: b.batch_no, assetId: b.asset_id, brand: b.brand, generic: b.generic, ...(b.strength ? { strength: b.strength } : {}),
  formulationVersion: b.formulation_version, manufacturerName: b.manufacturer_name, mfgDate: b.mfg_date, expiryDate: b.expiry_date, packCount: b.pack_count, status: b.status,
});

export async function createBatch(makerDid: string, body: unknown) {
  const b = parse(CreateBatchSchema, body);
  const lic = await licenceOf(makerDid, 'manufacturer');
  if (!lic) fail(403, 'LICENCE_MISSING');
  if (lic!.status !== 'active') fail(403, 'LICENCE_INACTIVE');
  if (await batchOf(b.batchNo)) fail(409, 'BATCH_EXISTS');
  if (b.expiryDate <= b.mfgDate) fail(400, 'VALIDATION_FAILED', 'Expiry must be after manufacture');
  const serials = Array.from({ length: b.packCount }, (_, i) => serialFor(b.batchNo, i + 1));
  const leaves = await Promise.all(serials.map((s) => leafHash(b.batchNo, s)));
  const levels = await buildTree(leaves);
  const merkleRoot = rootOf(levels);
  const meta = { batchNo: b.batchNo, brand: b.brand, generic: b.generic, strength: b.strength, formulationVersion: b.formulationVersion, mfgDate: b.mfgDate, expiryDate: b.expiryDate, packCount: b.packCount, merkleRoot, manufacturer: lic!.holder_name };
  const metadataHash = `0x${sha256Hex(canonical(meta))}`;
  const mediaHash = `0x${sha256Hex(serials.join('\n'))}`; // the printed serial / QR sheet
  const assetId = `sudophish-batch-${b.batchNo}`;
  await sethu.createAsset({ asset_id: assetId, creator_did: makerDid, owner_did: makerDid, metadata_hash: metadataHash, media_hash: mediaHash });
  await q(`INSERT INTO batches (batch_no, asset_id, metadata_hash, media_hash, merkle_root, manufacturer_did, manufacturer_name, mfg_licence_no, brand, generic, strength, formulation_version, mfg_date, expiry_date, pack_count)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [b.batchNo, assetId, metadataHash, mediaHash, merkleRoot, makerDid, lic!.holder_name, b.mfgLicenceNo, b.brand, b.generic, b.strength ?? null, b.formulationVersion, b.mfgDate, b.expiryDate, b.packCount]);
  await audit('batch_create', { batch: b.batchNo, asset: assetId });
  const packs = serials.map((s, i) => {
    const payload: PackPayload = { v: 1, s, b: b.batchNo, p: proofFor(levels, i) };
    return { serial: s, qr: encodeQr('pack', payload), url: verifyWebUrl(config.VERIFY_WEB_URL, 'pack', payload) };
  });
  return { batch: toInfo((await batchOf(b.batchNo))!), merkleRoot, metadataHash, packs };
}

export async function dispatchBatch(makerDid: string, batchNo: string, body: unknown) {
  const b = parse(DispatchBatchSchema, body);
  const batch = await batchOf(batchNo);
  if (!batch || batch.manufacturer_did !== makerDid) fail(404, 'NOT_FOUND');
  if (batch!.status !== 'active') fail(409, batch!.status === 'recalled' ? 'PACK_RECALLED' : 'PACK_ON_HOLD');
  // Triangle: manufacturer verifies the pharmacy's licence before supplying.
  const pharm = await licenceOf(b.pharmacyDid, 'pharmacy');
  if (!pharm || pharm.status !== 'active') fail(403, 'VERIFIER_NOT_LICENSED', 'This pharmacy has no active licence — stock not sent');
  // A pharmacy may receive the same batch more than once (reorders); each shipment is its own lot asset, batch credential and invoice.
  const sent = Number((await one<{ n: string }>('SELECT coalesce(sum(quantity),0)::text AS n FROM batch_dispatches WHERE batch_no = $1', [batchNo]))!.n);
  if (sent + b.quantity > batch!.pack_count) fail(409, 'VALIDATION_FAILED', `Only ${batch!.pack_count - sent} packs left in this batch`);
  const n = Number((await one<{ n: string }>('SELECT count(*)::text AS n FROM batch_dispatches WHERE batch_no = $1', [batchNo]))!.n) + 1;
  const dispatchId = `dsp_${batchNo}_${String(n).padStart(2, '0')}`;
  // One lot asset per shipment: created by the maker and transferred to the pharmacy on chain.
  const lotId = `sudophish-lot-${batchNo}-${String(n).padStart(2, '0')}`;
  await sethu.createAsset({ asset_id: lotId, creator_did: makerDid, owner_did: makerDid,
    metadata_hash: `0x${sha256Hex(canonical({ batchNo, dispatchId, pharmacyDid: b.pharmacyDid, quantity: b.quantity, parent: batch!.asset_id }))}`, media_hash: batch!.media_hash });
  await sethu.transferAsset(lotId, { new_owner_did: b.pharmacyDid, expected_owner_did: makerDid });
  const bc = await sethu.issueCredential({ issuer_did: makerDid, schema_id: SCHEMA_IDS.batch, holder_did: b.pharmacyDid, valid_until: endOfDay(batch!.expiry_date), claims: {
    batch_no: batchNo, asset_id: batch!.asset_id, dispatch_id: dispatchId, manufacturer_name: batch!.manufacturer_name, mfg_licence_no: batch!.mfg_licence_no,
    brand: batch!.brand, generic: batch!.generic, ...(batch!.strength ? { strength: batch!.strength } : {}), formulation_version: batch!.formulation_version,
    mfg_date: batch!.mfg_date, expiry_date: batch!.expiry_date, serial_merkle_root: batch!.merkle_root, pack_count: batch!.pack_count, dispatched_quantity: b.quantity,
  } });
  const total = b.quantity * Number(b.unitPrice);
  const makerLic = await licenceOf(makerDid, 'manufacturer');
  const recordId = randomUUID();
  const inv = await sethu.issueCredential({ issuer_did: makerDid, schema_id: SCHEMA_IDS.record, holder_did: b.pharmacyDid, claims: {
    record_id: recordId, record_type: 'invoice', issuer_name: batch!.manufacturer_name, issued_at: nowIso(),
    items: [`${batch!.brand} ${batch!.strength ?? ''} × ${b.quantity} @ ₹${b.unitPrice}`.replace('  ', ' ')], batch_nos: [batchNo],
    total_amount: money(total * 1.05), gst_amount: money(total * 0.05), ...(makerLic?.gstin ? { gstin: makerLic.gstin } : {}),
    buyer_name: pharm!.holder_name, dispatch_id: dispatchId,
  } });
  await q(`INSERT INTO records (credential_id, record_id, record_type, issuer_did, holder_did, batch_nos, total_amount) VALUES ($1,$2,'invoice',$3,$4,$5,$6)`,
    [inv.credential_id, recordId, makerDid, b.pharmacyDid, [batchNo], money(total * 1.05)]);
  await q(`INSERT INTO batch_dispatches (dispatch_id, batch_no, pharmacy_did, credential_id, invoice_credential_id, quantity, unit_price, total_amount) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [dispatchId, batchNo, b.pharmacyDid, bc.credential_id, inv.credential_id, b.quantity, b.unitPrice, money(total * 1.05)]);
  await audit('dispatch', { dispatch: dispatchId, credential: bc.credential_id, invoice: inv.credential_id });
  return { dispatchId, credentialId: bc.credential_id, invoiceCredentialId: inv.credential_id, pharmacyName: pharm!.holder_name, assetOwnerDid: b.pharmacyDid };
}

async function recallOf(batchNo: string) {
  return one<{ action: string; reason_code: string; reason_text: string; at: string }>('SELECT * FROM recalls WHERE batch_no = $1 ORDER BY at DESC LIMIT 1', [batchNo]);
}

export const batchesRouter = Router();

batchesRouter.post('/api/batches', requireAuth('manufacturer'), ah(async (req, res) => {
  res.status(201).json(await createBatch(req.account!.did, req.body));
}));

batchesRouter.get('/api/batches', requireAuth('manufacturer'), ah(async (req, res) => {
  const rows = await q<BatchRow>(`${BATCH_SQL} WHERE manufacturer_did = $1 ORDER BY created_at DESC`, [req.account!.did]);
  res.json(rows.map(toInfo));
}));

batchesRouter.get('/api/batches/:batchNo', ah(async (req, res) => {
  const b = await batchOf(String(req.params.batchNo));
  if (!b) fail(404, 'NOT_FOUND');
  res.json(toInfo(b!));
}));

batchesRouter.post('/api/batches/:batchNo/dispatch', requireAuth('manufacturer'), ah(async (req, res) => {
  res.status(201).json(await dispatchBatch(req.account!.did, String(req.params.batchNo), req.body));
}));

batchesRouter.get('/api/batches/:batchNo/history', ah(async (req, res) => {
  const b = await batchOf(String(req.params.batchNo));
  if (!b) fail(404, 'NOT_FOUND');
  const events: BatchHistoryEvent[] = [];
  for (const e of await sethu.getAssetHistory(b!.asset_id)) {
    if (e.event === 'created') events.push({ event: 'created', at: new Date(e.at).toISOString(), ...(e.to_did ? { toDid: e.to_did, toName: await nameOfDid(e.to_did) } : {}), note: `${b!.pack_count} packs made` });
  }
  if (!events.length) {
    // Sethu holds the asset even when its history reply has another shape: read the asset itself.
    const a = await sethu.getAsset(b!.asset_id).catch(() => undefined) as Record<string, unknown> | undefined;
    if (a) {
      const owner = String(a.creator_id ?? a.creator_did ?? a.current_owner_id ?? a.owner_did ?? b!.manufacturer_did);
      events.push({ event: 'created', at: new Date(typeof a.created_at === 'number' ? a.created_at : String(a.created_at ?? b!.created_at ?? Date.now())).toISOString(), toDid: owner, toName: await nameOfDid(owner), note: `${b!.pack_count} packs made (asset on Sethu)` });
    }
  }
  const lots = await q<{ batch_no: string; dispatch_id: string; quantity: number; pharmacy_did: string }>('SELECT * FROM batch_dispatches WHERE batch_no = $1 ORDER BY dispatched_at', [b!.batch_no]);
  for (const [i, l] of lots.entries()) {
    for (const e of await sethu.getAssetHistory(`sudophish-lot-${b!.batch_no}-${String(i + 1).padStart(2, '0')}`)) {
      if (e.event === 'transferred') events.push({ event: 'transferred', at: new Date(e.at).toISOString(), ...(e.from_did ? { fromDid: e.from_did } : {}), ...(e.to_did ? { toDid: e.to_did, toName: await nameOfDid(e.to_did) } : {}), note: `${l.quantity} packs (${l.dispatch_id})` });
    }
  }
  for (const r of await q<{ action: string; reason_text: string; at: string }>('SELECT * FROM recalls WHERE batch_no = $1 ORDER BY at', [b!.batch_no])) {
    events.push({ event: r.action === 'recall' ? 'recalled' : r.action === 'hold' ? 'on_hold' : 'released', at: new Date(r.at).toISOString(), note: r.reason_text });
  }
  events.sort((a, c) => a.at.localeCompare(c.at));
  res.json(events);
}));

batchesRouter.get('/api/stock', requireAuth('pharmacist'), ah(async (req, res) => {
  const me = req.account!;
  const rows = await q<BatchRow & { credential_id: string; quantity: number; dispatched_at: string; invoice_credential_id: string; total_amount: string }>(
    `SELECT b.*, to_char(b.expiry_date, 'YYYY-MM-DD') AS expiry_date, d.credential_id, d.quantity, d.dispatched_at, d.invoice_credential_id, d.total_amount
     FROM batch_dispatches d JOIN batches b ON b.batch_no = d.batch_no WHERE d.pharmacy_did = $1 ORDER BY d.dispatched_at DESC`, [me.did]);
  const out = [];
  for (const r of rows) {
    // Triangle: pharmacy verifies the manufacturer's licence (live, on every read).
    const maker = await licenceCheck(r.manufacturer_did, 'manufacturer');
    const inv = await sethu.getCredentialStatus(r.invoice_credential_id).catch(() => ({ status: 'active' as const }));
    const change = inv.status === 'active' ? undefined
      : await one<{ at: string; reason_text: string | null; reason_code: string }>('SELECT at, reason_text, reason_code FROM status_changes WHERE credential_id = $1 ORDER BY at DESC LIMIT 1', [r.invoice_credential_id]);
    out.push({
      batchNo: r.batch_no, brand: r.brand, generic: r.generic, credentialId: r.credential_id, receivedQuantity: r.quantity, status: r.status,
      expiryDate: r.expiry_date, receivedAt: new Date(r.dispatched_at).toISOString(),
      maker: { did: r.manufacturer_did, name: r.manufacturer_name, licenceStatus: maker.status },
      invoice: { credentialId: r.invoice_credential_id, totalAmount: r.total_amount, status: inv.status, ...(change ? { changedAt: new Date(change.at).toISOString(), reason: change.reason_text || change.reason_code.replace(/_/g, ' ') } : {}) },
    });
  }
  res.json(out);
}));

batchesRouter.post('/api/packs/verify', optionalAuth, ah(async (req, res) => {
  const b = parse(PackVerifySchema, req.body);
  let payload: PackPayload;
  try {
    const d = decodeQr(b.qr);
    if (d.kind !== 'pack') throw new Error('not a pack');
    payload = d.payload as PackPayload;
  } catch { res.json({ result: 'invalid' } satisfies PackVerifyResult); return; }
  const record = async (result: PackVerifyResult['result']) => {
    await q('INSERT INTO pack_scans (serial, context, result, geo_lat, geo_lng) VALUES ($1,$2,$3,$4,$5)', [payload.s, b.context, result, b.geo?.lat ?? null, b.geo?.lng ?? null]);
  };
  const batch = await batchOf(payload.b);
  if (!batch || !payload.s.startsWith(`${payload.b}-`)) { await record('invalid'); res.json({ result: 'invalid', serial: payload.s }); return; }
  const ok = await verifyProof(await leafHash(payload.b, payload.s), payload.p, batch.merkle_root);
  if (!ok) { await record('invalid'); res.json({ result: 'invalid', serial: payload.s }); return; }
  const info = toInfo(batch);
  const recall = await recallOf(batch.batch_no);
  const revocation = recall && batch.status !== 'active' ? { reasonCode: recall.reason_code, reasonText: recall.reason_text, at: new Date(recall.at).toISOString() } : undefined;
  const sale = await one<{ pharmacy_did: string; sold_at: string }>('SELECT * FROM pack_sales WHERE serial = $1', [payload.s]);
  let result: PackVerifyResult['result'] = 'genuine';
  if (batch.status === 'recalled') result = 'recalled';
  else if (batch.status === 'on_hold') result = 'on_hold';
  else if (new Date(`${batch.expiry_date}T23:59:59Z`).getTime() < Date.now()) result = 'expired';
  if (b.context === 'dispense') {
    const me = req.account;
    if (!me || me.role !== 'pharmacist') fail(401, 'UNAUTHENTICATED');
    if (!(await one('SELECT 1 FROM batch_dispatches WHERE batch_no = $1 AND pharmacy_did = $2', [batch.batch_no, me!.did]))) {
      await record('invalid');
      fail(409, 'BATCH_NOT_RECEIVED', `Batch ${batch.batch_no} was never sent to your pharmacy by its manufacturer`);
    }
    if (sale && result === 'genuine') result = 'already_dispensed';
  } else if (sale && result === 'genuine') {
    // Public scan of a sold pack: fine for the buyer, but many scans or far-apart scans look like a copy.
    const recent = Number((await one<{ n: string }>(`SELECT count(*)::text AS n FROM pack_scans WHERE serial = $1 AND context = 'public' AND scanned_at > now() - interval '24 hours'`, [payload.s]))!.n);
    if (recent >= 3) {
      result = 'suspected_clone';
      await q('INSERT INTO alerts (kind, ref, detail, geo_lat, geo_lng) VALUES ($1,$2,$3,$4,$5)', ['clone', payload.s, `Pack ${payload.s} scanned ${recent + 1} times in 24 h after sale`, b.geo?.lat ?? null, b.geo?.lng ?? null]);
    }
  }
  if (b.context === 'dispense' && sale) {
    await q('INSERT INTO alerts (kind, ref, detail) VALUES ($1,$2,$3)', ['clone', payload.s, `Pack ${payload.s} presented for sale again after it was sold`]);
  }
  await record(result);
  res.json({
    result, serial: payload.s, batch: info,
    ...(sale ? { sale: { pharmacyName: await nameOfDid(sale.pharmacy_did), soldAt: new Date(sale.sold_at).toISOString() } } : {}),
    ...(revocation ? { revocation } : {}),
  } satisfies PackVerifyResult);
}));

batchesRouter.get('/api/stock/returns', requireAuth('pharmacist'), ah(async (req, res) => {
  const me = req.account!;
  const rows = await q<{ batch_no: string; brand: string; status: string; expiry_date: string; quantity: number; sold: string; returned: string }>(
    `SELECT b.batch_no, b.brand, b.status, to_char(b.expiry_date,'YYYY-MM-DD') AS expiry_date, sum(d.quantity)::int AS quantity,
       (SELECT count(*) FROM pack_sales s WHERE s.batch_no = b.batch_no AND s.pharmacy_did = $1)::text AS sold,
       (SELECT coalesce(sum(r.quantity),0) FROM stock_returns r WHERE r.batch_no = b.batch_no AND r.pharmacy_did = $1)::text AS returned
     FROM batch_dispatches d JOIN batches b ON b.batch_no = d.batch_no
     WHERE d.pharmacy_did = $1 AND (b.status <> 'active' OR b.expiry_date < now()::date)
     GROUP BY b.batch_no, b.brand, b.status, b.expiry_date`, [me.did]);
  const out = [];
  for (const r of rows) {
    const held = r.quantity - Number(r.sold) - Number(r.returned);
    if (held <= 0) continue;
    const rec = await recallOf(r.batch_no);
    const expired = new Date(`${r.expiry_date}T23:59:59Z`).getTime() < Date.now();
    out.push({ batchNo: r.batch_no, brand: r.brand, reasonCode: expired && r.status === 'active' ? 'expired' : rec?.reason_code ?? r.status, reasonText: expired && r.status === 'active' ? 'Past expiry date' : rec?.reason_text ?? '', quantityHeld: held });
  }
  res.json(out);
}));

batchesRouter.post('/api/stock/return', requireAuth('pharmacist'), ah(async (req, res) => {
  const b = parse(StockReturnSchema, req.body);
  if (!(await one('SELECT 1 FROM batch_dispatches WHERE batch_no = $1 AND pharmacy_did = $2', [b.batchNo, req.account!.did]))) fail(404, 'BATCH_NOT_RECEIVED');
  await q('INSERT INTO stock_returns (pharmacy_did, batch_no, quantity, reason_code) VALUES ($1,$2,$3,$4)', [req.account!.did, b.batchNo, b.quantity, b.reasonCode]);
  await audit('return', { batch: b.batchNo, qty: b.quantity });
  res.status(204).end();
}));

const toRecall = (r: { batch_no: string; brand: string; action: string; reason_code: string; reason_text: string; severity: string; at: string; pharmacies_notified: number; patients_notified: number }): Recall => ({
  batchNo: r.batch_no, brand: r.brand, action: r.action as Recall['action'], reasonCode: r.reason_code, reasonText: r.reason_text, severity: r.severity as Recall['severity'],
  at: new Date(r.at).toISOString(), pharmaciesNotified: r.pharmacies_notified, patientsNotified: r.patients_notified,
});

batchesRouter.post('/api/recalls', requireAuth('manufacturer'), ah(async (req, res) => {
  const b = parse(CreateRecallSchema, req.body);
  const me = req.account!;
  const batch = await batchOf(b.batchNo);
  if (!batch) fail(404, 'NOT_FOUND');
  if (batch!.manufacturer_did !== me.did) fail(403, 'NOT_ISSUER');
  const allowed = b.action === 'recall' ? ['quality_recall', 'formulation_discontinued'] : b.action === 'hold' ? ['quality_hold'] : ['released'];
  if (b.action !== 'release' && !allowed.includes(b.reasonCode)) fail(400, 'VALIDATION_FAILED', `Reason must be one of: ${allowed.join(', ')}`);
  if (batch!.status === 'recalled') fail(409, 'PACK_RECALLED', 'This batch is already recalled');
  if (b.action === 'release' && batch!.status !== 'on_hold') fail(409, 'NOT_SUSPENDED', 'Only a batch on hold can be released');
  const dispatches = await q<{ credential_id: string }>('SELECT credential_id FROM batch_dispatches WHERE batch_no = $1', [b.batchNo]);
  for (const d of dispatches) {
    const { status } = await sethu.getCredentialStatus(d.credential_id);
    if (b.action === 'recall' && status !== 'revoked') await sethu.revokeCredential(d.credential_id);
    if (b.action === 'hold' && status === 'active') await sethu.suspendCredential(d.credential_id);
    if (b.action === 'release' && status === 'suspended') await sethu.reinstateCredential(d.credential_id);
    await logStatusChange({ credentialId: d.credential_id, schemaId: SCHEMA_IDS.batch, issuerDid: me.did, action: b.action === 'recall' ? 'revoked' : b.action === 'hold' ? 'suspended' : 'reinstated',
      reasonCode: b.action === 'release' ? 'released' : b.reasonCode, reasonText: b.reasonText, visibility: 'public', by: me.id });
  }
  await q('UPDATE batches SET status = $2 WHERE batch_no = $1', [b.batchNo, b.action === 'recall' ? 'recalled' : b.action === 'hold' ? 'on_hold' : 'active']);
  const patients = Number((await one<{ n: string }>(`SELECT count(DISTINCT holder_did)::text AS n FROM records WHERE record_type = 'receipt' AND $1 = ANY(batch_nos)`, [b.batchNo]))!.n);
  const r = (await one<Parameters<typeof toRecall>[0]>(
    `INSERT INTO recalls (batch_no, action, reason_code, reason_text, severity, pharmacies_notified, patients_notified) VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING *, (SELECT brand FROM batches WHERE batch_no = $1) AS brand`,
    [b.batchNo, b.action, b.action === 'release' ? 'released' : b.reasonCode, b.reasonText, b.severity, dispatches.length, patients]))!;
  await audit('recall', { batch: b.batchNo, action: b.action });
  res.status(201).json(toRecall(r));
}));

batchesRouter.get('/api/recalls', ah(async (_req, res) => {
  const rows = await q<Parameters<typeof toRecall>[0]>('SELECT r.*, b.brand FROM recalls r JOIN batches b ON b.batch_no = r.batch_no ORDER BY r.at DESC LIMIT 100');
  res.json(rows.map(toRecall));
}));

/** Read-only: Sethu's raw replies for one batch asset, to compare with what the app shows. */
batchesRouter.get('/api/diag/sethu-asset/:batchNo', requireAuth('manufacturer', 'regulator'), ah(async (req, res) => {
  const b = await batchOf(String(req.params.batchNo));
  if (!b) fail(404, 'NOT_FOUND');
  const live = sethu as unknown as { raw?: (p: string) => Promise<unknown> };
  if (!live.raw) { res.json({ mode: sethu.mode, note: 'Only in live mode' }); return; }
  const id = encodeURIComponent(b!.asset_id);
  const safe = (p: string) => live.raw!(p).catch((e: Error) => ({ error: e.message }));
  res.json({ mode: sethu.mode, assetId: b!.asset_id, asset: await safe(`/v1/assets/${id}`), history: await safe(`/v1/assets/${id}/history`) });
}));
