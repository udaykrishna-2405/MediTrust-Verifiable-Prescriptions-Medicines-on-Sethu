/** Records an organisation issued (lab reports, receipts, invoices), with live status. */
import { Router } from 'express';
import { q } from '../db';
import { requireAuth } from '../auth';
import { sethu } from '../sethu';
import { ah } from '../util/http';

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
