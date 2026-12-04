/** T1 · Government (demo regulator) licenses doctors, labs, pharmacies and manufacturers. */
import { createHash } from 'node:crypto';
import { Router } from 'express';
import { CreateLicenceSchema, DEMO_REGISTER_SOURCE, SCHEMA_IDS, type Licence } from '@meditrust/shared';
import { config } from '../config';
import { one, q } from '../db';
import { requireAuth } from '../auth';
import { audit } from '../audit';
import { sethu } from '../sethu';
import { ah, fail, parse } from '../util/http';
import { storeFile } from './files';
import { endOfDay, licenceCheck, licenceOf, type LicenceRow } from './common';

export const photoKey = createHash('sha256').update(`photo:${config.SERVER_SECRET}`).digest();

export const toLicence = (l: LicenceRow): Licence => ({
  credentialId: l.credential_id, holderDid: l.holder_did, licenceType: l.licence_type, holderName: l.holder_name,
  licenceNo: l.licence_no, authority: l.authority, status: l.status as Licence['status'], validUntil: l.valid_until,
  registerSource: l.register_source, ...(l.status_reason ? { statusReason: l.status_reason } : {}),
});

export async function issueLicence(issuerDid: string, body: unknown): Promise<Licence> {
  const b = parse(CreateLicenceSchema, body);
  if (b.licenceType === 'doctor' && !b.qualification) fail(400, 'VALIDATION_FAILED', 'Doctors need a qualification');
  if (b.licenceType !== 'doctor' && !b.address) fail(400, 'VALIDATION_FAILED', 'Labs, pharmacies and manufacturers need an address');
  const existing = await licenceOf(b.holderDid, b.licenceType);
  if (existing && (existing.status === 'active' || existing.status === 'suspended')) fail(409, 'VALIDATION_FAILED', 'This DID already holds a licence of this type');
  let photo: { ref: string; sha256: string } | undefined;
  if (b.photoBase64) photo = await storeFile(b.holderDid, 'image/jpeg', Buffer.from(b.photoBase64.replace(/^data:[^,]+,/, ''), 'base64'), photoKey);
  const claims: Record<string, unknown> = {
    licence_type: b.licenceType, holder_name: b.holderName, licence_no: b.licenceNo, authority: b.authority,
    qualification: b.qualification, specialty: b.specialty, address: b.address, gstin: b.gstin,
    photo_ref: photo?.ref, photo_sha256: photo?.sha256, register_source: DEMO_REGISTER_SOURCE,
  };
  for (const k of Object.keys(claims)) if (claims[k] === undefined) delete claims[k];
  const c = await sethu.issueCredential({ issuer_did: issuerDid, schema_id: SCHEMA_IDS.licence, holder_did: b.holderDid, claims, valid_until: endOfDay(b.validUntil) });
  await q(`INSERT INTO licences (credential_id, licence_type, holder_did, holder_name, licence_no, authority, qualification, specialty, photo_ref, address, gstin, register_source, valid_until)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [c.credential_id, b.licenceType, b.holderDid, b.holderName, b.licenceNo, b.authority, b.qualification ?? null, b.specialty ?? null, photo?.ref ?? null, b.address ?? null, b.gstin ?? null, DEMO_REGISTER_SOURCE, b.validUntil]);
  await audit('licence_issue', { credential: c.credential_id, type: b.licenceType });
  return toLicence((await licenceOf(b.holderDid, b.licenceType))!);
}

export const licencesRouter = Router();

licencesRouter.get('/api/licences', requireAuth('regulator'), ah(async (req, res) => {
  const type = typeof req.query.licenceType === 'string' ? req.query.licenceType : undefined;
  const rows = await q<{ holder_did: string; licence_type: string }>(
    `SELECT DISTINCT ON (holder_did, licence_type) holder_did, licence_type FROM licences ${type ? 'WHERE licence_type = $1' : ''} ORDER BY holder_did, licence_type, created_at DESC`, type ? [type] : []);
  const out = [];
  for (const r of rows) { const l = await licenceOf(r.holder_did, r.licence_type); if (l) out.push(toLicence(l)); }
  res.json(out);
}));

licencesRouter.post('/api/licences', requireAuth('regulator'), ah(async (req, res) => {
  res.status(201).json(await issueLicence(req.account!.did, req.body));
}));

licencesRouter.get('/api/licences/check/:did', ah(async (req, res) => {
  res.json(await licenceCheck(String(req.params.did)));
}));

licencesRouter.get('/api/licences/mine', requireAuth('doctor', 'lab', 'pharmacist', 'manufacturer'), ah(async (req, res) => {
  const l = await licenceOf(req.account!.did);
  if (!l) fail(404, 'LICENCE_MISSING');
  res.json(toLicence(l!));
}));

/** Reason text of the latest status change (for statusReason on licences). */
export async function latestReason(credentialId: string): Promise<string | undefined> {
  return (await one<{ reason_text: string }>('SELECT reason_text FROM status_changes WHERE credential_id = $1 ORDER BY at DESC LIMIT 1', [credentialId]))?.reason_text;
}
