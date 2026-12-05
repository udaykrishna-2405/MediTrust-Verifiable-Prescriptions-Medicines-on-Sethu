/** Patient vault: held credentials (decoded, with live status), inbox, recall alerts; staff held credentials. */
import { Router } from 'express';
import { DISCLOSURE, SCHEMA_IDS, type VaultAlert, type VaultCredential, type VaultInboxItem } from '@meditrust/shared';
import { one, q } from '../db';
import { requireAuth } from '../auth';
import { sethu, decodeCredential } from '../sethu';
import { isoTime } from '../sethu/sdjwt';
import { config } from '../config';
import { credentialTypeOf } from '../sethu/schemas';
import { ah } from '../util/http';
import { decrypt } from '../util/crypto';
import { nameOfDid } from './common';
import { orderQrOf, type OrderRow } from './orders';
import { recordQrOf } from './records';

export async function heldCredentials(did: string): Promise<VaultCredential[]> {
  const list = await sethu.listCredentials('held', did);
  // Each credential is independent: build them in parallel (the Sethu client rate-limits its own calls).
  const built = await Promise.all(list.map((c) => buildOne(c).catch(() => null)));
  return built.filter((x): x is VaultCredential => x !== null).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}

async function buildOne(c: Awaited<ReturnType<typeof sethu.listCredentials>>[number]): Promise<VaultCredential | null> {
  {
    let dec;
    try { dec = decodeCredential(c.credential); } catch { return null; }
    const { status } = await sethu.getCredentialStatus(c.credential_id).catch(() => ({ status: 'active' as const }));
    // Live Sethu and our mock differ in small ways; take each field from wherever it is and fall back to what Sethu sent alongside.
    const schemaId = (dec.schemaId && /^sudophish-/.test(dec.schemaId) ? dec.schemaId : c.schema_id) ?? dec.schemaId ?? '';
    const issuerDid = dec.issuer ?? c.issuer_did ?? (await one<{ issuer_did: string }>(
      `SELECT issuer_did FROM records WHERE credential_id = $1 UNION ALL SELECT doctor_did FROM orders WHERE credential_id = $1 LIMIT 1`, [c.credential_id]).catch(() => undefined))?.issuer_did
      ?? (schemaId === SCHEMA_IDS.healthId || schemaId === SCHEMA_IDS.licence ? config.DID_REGULATOR : undefined) ?? 'did:sethu:unknown';
    const exp = dec.validUntil ?? isoTime(c.valid_until);
    const item: VaultCredential = {
      credentialId: c.credential_id, schemaId, credentialType: credentialTypeOf(schemaId), issuerDid, issuerName: await nameOfDid(issuerDid),
      credential: c.credential, claims: dec.claims,
      receivedAt: dec.issuedAt ?? isoTime(c.issued_at) ?? isoTime(dec.claims.issued_at) ?? new Date().toISOString(),
      ...(exp ? { validUntil: exp.slice(0, 10) } : {}),
      status,
    };
    if (schemaId === SCHEMA_IDS.order) {
      const o = await one<OrderRow>('SELECT * FROM orders WHERE credential_id = $1', [c.credential_id]);
      if (o) Object.assign(item, orderQrOf(o), { orderState: o.status });
    }
    if (schemaId === SCHEMA_IDS.record) {
      const r = await one<{ report_ref: string | null; report_key_enc: Buffer | null }>('SELECT report_ref, report_key_enc FROM records WHERE credential_id = $1', [c.credential_id]);
      if (r) item.verifyUrl = recordQrOf(c.credential_id).verifyUrl;
      if (r?.report_ref && r.report_key_enc && dec.claims.report_sha256) item.report = { ref: r.report_ref, sha256: String(dec.claims.report_sha256), key: decrypt(r.report_key_enc).toString('utf8') };
    }
    return item;
  }
}

export const vaultRouter = Router();

vaultRouter.get('/api/vault/credentials', requireAuth('patient'), ah(async (req, res) => { res.json(await heldCredentials(req.account!.did)); }));
vaultRouter.get('/api/credentials/held', requireAuth(), ah(async (req, res) => { res.json(await heldCredentials(req.account!.did)); }));
vaultRouter.post('/api/vault/ack', requireAuth('patient'), ah(async (_req, res) => { res.status(204).end(); }));

vaultRouter.get('/api/vault/requests', requireAuth('patient'), ah(async (req, res) => {
  const me = req.account!;
  const rows = await q<{ id: string; purpose: keyof typeof DISCLOSURE; order_id_hash: string | null; record_credential_id: string | null; expires_at: string; verifier_account: string }>(
    `SELECT * FROM presentation_requests WHERE holder_did = $1 AND status = 'pending' AND expires_at > now() ORDER BY created_at DESC`, [me.did]);
  const out: VaultInboxItem[] = [];
  for (const r of rows) {
    const v = await one<{ org_name: string | null; display_name: string | null }>('SELECT org_name, display_name FROM accounts WHERE id = $1', [r.verifier_account]);
    let credentialId: string | undefined;
    if (r.order_id_hash) credentialId = (await one<{ credential_id: string }>('SELECT credential_id FROM orders WHERE order_id_hash = $1', [r.order_id_hash]))?.credential_id;
    if (r.record_credential_id) credentialId = r.record_credential_id;
    if (r.purpose === 'patient-identity') credentialId = (await one<{ credential_id: string }>('SELECT credential_id FROM health_ids WHERE patient_did = $1', [me.did]))?.credential_id;
    out.push({ requestId: r.id, purpose: r.purpose, verifierName: v?.org_name ?? v?.display_name ?? 'Verifier', ...(credentialId ? { credentialId } : {}), expiresAt: new Date(r.expires_at).toISOString() });
  }
  res.json(out);
}));

/** Recall alerts come from the batch numbers on the patient's own receipts — no patient list in the supply chain. */
vaultRouter.get('/api/vault/alerts', requireAuth('patient'), ah(async (req, res) => {
  const me = req.account!;
  const rows = await q<{ credential_id: string; batch_no: string; brand: string; status: string; action: string; reason_text: string; at: string; issuer_did: string }>(
    `SELECT DISTINCT ON (rc.credential_id, b.batch_no) rc.credential_id, b.batch_no, b.brand, b.status, r.action, r.reason_text, r.at, rc.issuer_did
     FROM records rc JOIN batches b ON b.batch_no = ANY(rc.batch_nos) JOIN recalls r ON r.batch_no = b.batch_no
     WHERE rc.holder_did = $1 AND rc.record_type = 'receipt' AND b.status <> 'active'
     ORDER BY rc.credential_id, b.batch_no, r.at DESC`, [me.did]);
  const alerts: VaultAlert[] = [];
  for (const r of rows) {
    const recalled = r.status === 'recalled';
    alerts.push({
      alertId: `recall:${r.batch_no}:${r.credential_id}`, kind: recalled ? 'recall' : 'quality_hold',
      title: recalled ? `Stop using ${r.brand} — batch ${r.batch_no} is recalled` : `${r.brand} batch ${r.batch_no} is on quality hold`,
      detail: `${r.reason_text}. You bought it at ${await nameOfDid(r.issuer_did)}. ${recalled ? 'Return it to the pharmacy and ask your doctor about a replacement.' : 'Keep it aside until the maker releases or recalls it.'}`,
      credentialId: r.credential_id, batchNo: r.batch_no, createdAt: new Date(r.at).toISOString(),
    });
  }
  const cancelled = await q<{ credential_id: string; title: string; reason_text: string; at: string }>(
    `SELECT o.credential_id, o.title, s.reason_text, s.at FROM orders o JOIN status_changes s ON s.credential_id = o.credential_id
     WHERE o.holder_did = $1 AND o.status = 'cancelled' AND s.reason_code = 'cancelled_by_doctor'`, [me.did]);
  for (const c of cancelled) alerts.push({ alertId: `cancel:${c.credential_id}`, kind: 'order_cancelled', title: `Your doctor cancelled: ${c.title}`, detail: c.reason_text, credentialId: c.credential_id, createdAt: new Date(c.at).toISOString() });
  res.json(alerts.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}));
