/** Doctor Identity QR (T1 in person): public profile and live "Confirm in person" checks. */
import { randomBytes, randomInt } from 'node:crypto';
import { Router } from 'express';
import { RespondDoctorCheckSchema, StartDoctorCheckSchema, type DoctorCheck } from '@meditrust/shared';
import { config, sethuMode } from '../config';
import { one, q } from '../db';
import { passkeysOf, requireAuth, requirePasskey, verifyAssertion } from '../auth';
import { sethu } from '../sethu';
import { ah, fail, parse } from '../util/http';
import { decrypt } from '../util/crypto';
import { licenceOf } from './common';
import { photoKey } from './licences';

async function photoDataUrl(ref: string | null): Promise<string | undefined> {
  if (!ref) return undefined;
  const f = await one<{ media_type: string; ciphertext: Buffer }>('SELECT media_type, ciphertext FROM files WHERE ref = $1', [ref]);
  if (!f) return undefined;
  try { return `data:${f.media_type};base64,${decrypt(f.ciphertext, photoKey).toString('base64')}`; } catch { return undefined; }
}

export const doctorsRouter = Router();

doctorsRouter.get('/api/doctors/:doctorDid', ah(async (req, res) => {
  const l = await licenceOf(String(req.params.doctorDid), 'doctor');
  if (!l) fail(404, 'LICENCE_MISSING');
  const photo = await photoDataUrl(l!.photo_ref);
  res.json({
    doctorDid: l!.holder_did,
    licence: { status: l!.status, holderName: l!.holder_name, licenceNo: l!.licence_no, authority: l!.authority,
      ...(l!.qualification ? { qualification: l!.qualification } : {}), ...(l!.specialty ? { specialty: l!.specialty } : {}),
      ...(photo ? { photoDataUrl: photo } : {}), registerSource: l!.register_source, validUntil: l!.valid_until },
    statusSource: sethuMode === 'live' ? 'sethu' : 'mock', checkedAt: new Date().toISOString(),
  });
}));

async function checkView(id: string): Promise<DoctorCheck> {
  const c = await one<{ check_id: string; doctor_did: string; status: string; match_code: string; result: DoctorCheck['doctor'] | null; expires_at: string }>('SELECT * FROM doctor_checks WHERE check_id::text = $1', [id]);
  if (!c) fail(404, 'NOT_FOUND');
  let status = c!.status;
  if (status === 'pending' && new Date(c!.expires_at).getTime() < Date.now()) { status = 'expired'; await q(`UPDATE doctor_checks SET status = 'expired' WHERE check_id = $1`, [c!.check_id]); }
  return { checkId: c!.check_id, status: status as DoctorCheck['status'], matchCode: c!.match_code, ...(c!.result ? { doctor: c!.result } : {}) };
}

doctorsRouter.post('/api/doctor-checks', ah(async (req, res) => {
  const b = parse(StartDoctorCheckSchema, req.body);
  if (!(await licenceOf(b.doctorDid, 'doctor'))) fail(404, 'LICENCE_MISSING');
  const c = (await one<{ check_id: string }>('INSERT INTO doctor_checks (doctor_did, nonce, match_code) VALUES ($1,$2,$3) RETURNING check_id',
    [b.doctorDid, randomBytes(32).toString('base64url'), String(randomInt(1000, 9999))]))!;
  res.status(201).json(await checkView(c.check_id));
}));

doctorsRouter.get('/api/doctor-checks', requireAuth('doctor'), ah(async (req, res) => {
  const rows = await q<{ check_id: string; match_code: string; nonce: string; created_at: string; expires_at: string }>(
    `SELECT * FROM doctor_checks WHERE doctor_did = $1 AND status = 'pending' AND expires_at > now() ORDER BY created_at DESC`, [req.account!.did]);
  const creds = (await passkeysOf(req.account!.id)).map((p) => p.credential_id);
  res.json(rows.map((r) => ({ checkId: r.check_id, matchCode: r.match_code, challenge: r.nonce, rpId: config.WEBAUTHN_RP_ID, allowCredentials: creds,
    createdAt: new Date(r.created_at).toISOString(), expiresAt: new Date(r.expires_at).toISOString() })));
}));

doctorsRouter.get('/api/doctor-checks/:checkId', ah(async (req, res) => { res.json(await checkView(String(req.params.checkId))); }));

doctorsRouter.post('/api/doctor-checks/:checkId/respond', requireAuth('doctor'), ah(async (req, res) => {
  const b = parse(RespondDoctorCheckSchema, req.body);
  const me = req.account!;
  const c = await one<{ check_id: string; doctor_did: string; nonce: string; status: string; expires_at: string }>('SELECT * FROM doctor_checks WHERE check_id::text = $1', [String(req.params.checkId)]);
  if (!c || c.doctor_did !== me.did) fail(404, 'NOT_FOUND');
  if (c!.status !== 'pending' || new Date(c!.expires_at).getTime() < Date.now()) fail(410, 'REQUEST_EXPIRED');
  if (!b.allow) { await q(`UPDATE doctor_checks SET status = 'declined' WHERE check_id = $1`, [c!.check_id]); res.status(204).end(); return; }
  await requirePasskey(me.id);
  if (!b.passkeyAssertion) fail(400, 'PASSKEY_REQUIRED');
  await verifyAssertion(me.id, b.passkeyAssertion, c!.nonce, me.did);
  // Fresh licence presentation from the doctor's DID, bound to this check's nonce.
  const l = (await licenceOf(me.did, 'doctor'))!;
  const { presentation } = await sethu.createPresentation({ credential_id: l.credential_id, holder_did: me.did, disclose: ['qualification', 'specialty'], nonce: c!.nonce, audience: `doctor-check:${c!.check_id}` });
  const v = await sethu.verify({ credential: presentation, nonce: c!.nonce, audience: `doctor-check:${c!.check_id}` });
  const photo = await photoDataUrl(l.photo_ref);
  const doctor = { did: me.did, name: l.holder_name, licenceNo: l.licence_no, authority: l.authority, ...(l.qualification ? { qualification: l.qualification } : {}),
    ...(l.specialty ? { specialty: l.specialty } : {}), ...(photo ? { photoDataUrl: photo } : {}), licenceStatus: v.valid ? 'active' : l.status, registerSource: l.register_source };
  await q('UPDATE doctor_checks SET status = $2, result = $3 WHERE check_id = $1', [c!.check_id, v.valid ? 'verified' : 'failed', JSON.stringify(doctor)]);
  res.status(204).end();
}));
