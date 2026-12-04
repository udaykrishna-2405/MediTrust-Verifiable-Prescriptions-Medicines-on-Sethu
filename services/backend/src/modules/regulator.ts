/** Reports from the public, regulator alerts, audit chain check. */
import { Router } from 'express';
import { ReportSchema } from '@meditrust/shared';
import { q } from '../db';
import { optionalAuth, requireAuth } from '../auth';
import { verifyAudit } from '../audit';
import { ah, parse } from '../util/http';

export const regulatorRouter = Router();

regulatorRouter.post('/api/reports', optionalAuth, ah(async (req, res) => {
  const b = parse(ReportSchema, req.body);
  let evidence: unknown = null;
  if (b.evidence) { try { evidence = JSON.parse(b.evidence); } catch { evidence = { text: b.evidence }; } }
  await q('INSERT INTO reports (kind, ref, note, evidence, geo_lat, geo_lng) VALUES ($1,$2,$3,$4,$5,$6)',
    [b.kind, b.ref, b.note ?? null, evidence ? JSON.stringify(evidence) : null, b.geo?.lat ?? null, b.geo?.lng ?? null]);
  await q('INSERT INTO alerts (kind, ref, detail, geo_lat, geo_lng) VALUES ($1,$2,$3,$4,$5)',
    [`${b.kind}_report`, b.ref, b.note ?? `Reported ${b.kind}`, b.geo?.lat ?? null, b.geo?.lng ?? null]);
  res.status(204).end();
}));

regulatorRouter.get('/api/regulator/alerts', requireAuth('regulator'), ah(async (_req, res) => {
  const rows = await q<{ id: string; kind: string; ref: string; detail: string; created_at: string; geo_lat: number | null; geo_lng: number | null }>('SELECT * FROM alerts ORDER BY created_at DESC LIMIT 200');
  res.json(rows.map((r) => ({ id: r.id, kind: r.kind, ref: r.ref, detail: r.detail, createdAt: new Date(r.created_at).toISOString(), ...(r.geo_lat !== null ? { geo: { lat: r.geo_lat, lng: r.geo_lng } } : {}) })));
}));

regulatorRouter.get('/api/audit/verify', requireAuth('regulator'), ah(async (_req, res) => { res.json(await verifyAudit()); }));
