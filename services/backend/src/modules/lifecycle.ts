/**
 * Revoke / suspend / reinstate — only the issuer of a credential may change its status.
 * Sethu stores the status; reasons stay in status_changes.
 */
import { Router } from 'express';
import { PUBLIC_REVOCATION_SCHEMAS, REVOCATION_REASONS, ReinstateSchema, RevokeSchema, SUSPENSION_REASONS, SuspendSchema, type SchemaId } from '@meditrust/shared';
import { one, q } from '../db';
import { audit } from '../audit';
import { optionalAuth, requireAuth } from '../auth';
import { sethu, decodeCredential } from '../sethu';
import { ah, fail, parse } from '../util/http';
import { logStatusChange } from './common';

async function credentialMeta(id: string): Promise<{ issuer: string; schemaId: SchemaId }> {
  const c = await sethu.getCredential(id);
  const d = decodeCredential(c.credential);
  return { issuer: d.issuer ?? '', schemaId: (d.schemaId ?? '') as SchemaId };
}

/** Keep local mirrors in step with Sethu. */
async function mirror(id: string, schemaId: SchemaId, status: string, reason?: string) {
  if (schemaId === 'sudophish-licence-v1') await q('UPDATE licences SET status = $2, status_reason = $3 WHERE credential_id = $1', [id, status, reason ?? null]);
  if (schemaId === 'sudophish-order-v1' && status === 'revoked') await q(`UPDATE orders SET status = 'cancelled' WHERE credential_id = $1 AND status NOT IN ('used_up','cancelled')`, [id]);
}

export const lifecycleRouter = Router();

lifecycleRouter.get('/api/credentials/:credentialId/status', ah(async (req, res) => {
  const id = String(req.params.credentialId);
  const { status } = await sethu.getCredentialStatus(id);
  const { schemaId } = await credentialMeta(id);
  const last = await one<{ at: string; reason_code: string; reason_text: string; visibility: string }>('SELECT * FROM status_changes WHERE credential_id = $1 ORDER BY at DESC LIMIT 1', [id]);
  res.json({
    credentialId: id, schemaId, status,
    ...(last ? { changedAt: new Date(last.at).toISOString(), reasonCode: last.reason_code, ...(last.visibility === 'public' ? { reasonText: last.reason_text } : {}) } : {}),
  });
}));

for (const action of ['revoke', 'suspend', 'reinstate'] as const) {
  lifecycleRouter.post(`/api/credentials/:credentialId/${action}`, requireAuth('doctor', 'lab', 'pharmacist', 'manufacturer', 'regulator'), ah(async (req, res) => {
    const id = String(req.params.credentialId);
    const me = req.account!;
    const { issuer, schemaId } = await credentialMeta(id);
    if (issuer !== me.did) fail(403, 'NOT_ISSUER');
    let reasonCode = 'reinstated';
    let reasonText = 'Reinstated by the issuer';
    if (action === 'reinstate') {
      const b = parse(ReinstateSchema, req.body ?? {});
      if (b.note) reasonText = b.note;
      if ((await sethu.getCredentialStatus(id)).status !== 'suspended') fail(409, 'NOT_SUSPENDED');
      await sethu.reinstateCredential(id);
    } else {
      const b = parse(action === 'revoke' ? RevokeSchema : SuspendSchema, req.body);
      const allowed: readonly string[] = (action === 'revoke' ? REVOCATION_REASONS : SUSPENSION_REASONS)[schemaId] ?? [];
      if (!allowed.includes(b.reasonCode)) fail(400, 'VALIDATION_FAILED', `Reason must be one of: ${allowed.join(', ') || 'none allowed'}`);
      reasonCode = b.reasonCode; reasonText = b.reasonText;
      if (action === 'revoke') await sethu.revokeCredential(id); else await sethu.suspendCredential(id);
    }
    const status = action === 'revoke' ? 'revoked' : action === 'suspend' ? 'suspended' : 'active';
    await logStatusChange({ credentialId: id, schemaId, issuerDid: me.did, action: action === 'revoke' ? 'revoked' : action === 'suspend' ? 'suspended' : 'reinstated',
      reasonCode, reasonText, visibility: PUBLIC_REVOCATION_SCHEMAS.includes(schemaId) ? 'public' : 'restricted', by: me.id });
    await mirror(id, schemaId, status, action === 'reinstate' ? undefined : reasonText);
    if (schemaId === 'sudophish-licence-v1') {
      const holder = await one<{ holder_name: string; licence_type: string }>('SELECT holder_name, licence_type FROM licences WHERE credential_id = $1', [id]);
      const who = holder ? `${holder.holder_name} (${holder.licence_type})` : 'Licence';
      const kind = action === 'revoke' ? 'licence_revoked' : action === 'suspend' ? 'licence_suspended' : 'licence_reinstated';
      const verb = action === 'revoke' ? 'revoked' : action === 'suspend' ? 'suspended' : 'reinstated';
      await q('INSERT INTO alerts (kind, ref, detail) VALUES ($1,$2,$3)', [kind, id, `${who} ${verb} — ${reasonText}`]);
    }
    await audit('status_change', { credential: id, action });
    const last = await one<{ at: string }>('SELECT at FROM status_changes WHERE credential_id = $1 ORDER BY at DESC LIMIT 1', [id]);
    res.json({ credentialId: id, schemaId, status, changedAt: new Date(last!.at).toISOString(), reasonCode, reasonText });
  }));
}

lifecycleRouter.get('/api/revocations', optionalAuth, ah(async (req, res) => {
  const isRegulator = req.account?.role === 'regulator';
  const params: unknown[] = [];
  const where: string[] = [];
  if (!isRegulator) where.push(`visibility = 'public'`);
  if (typeof req.query.since === 'string') { params.push(req.query.since); where.push(`at >= $${params.length}`); }
  if (typeof req.query.schemaId === 'string') { params.push(req.query.schemaId); where.push(`schema_id = $${params.length}`); }
  const rows = await q<{ credential_id: string; schema_id: string; issuer_did: string; issuer_name: string; action: string; reason_code: string; reason_text: string; visibility: string; at: string }>(
    `SELECT * FROM status_changes ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY at DESC LIMIT 200`, params);
  res.json(rows.map((r) => ({
    credentialId: r.credential_id, schemaId: r.schema_id, issuerDid: r.issuer_did, issuerName: r.issuer_name, action: r.action, reasonCode: r.reason_code,
    ...(r.visibility === 'public' || isRegulator ? { reasonText: r.reason_text } : {}), visibility: r.visibility, at: new Date(r.at).toISOString(),
  })));
}));
