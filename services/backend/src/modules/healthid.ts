/** T0 · Government issues a health ID card to each patient at sign-up. */
import { randomInt } from 'node:crypto';
import { REGISTER_SOURCE, SCHEMA_IDS } from '@meditrust/shared';
import { q } from '../db';
import { sethu } from '../sethu';
import { audit } from '../audit';
import { ageBandOf, regulatorDid } from './common';

export async function issueHealthId(p: {
  patientDid: string; name: string; yearOfBirth: number; gender?: string; bloodGroup?: string; emergencyContact?: string;
}): Promise<{ credentialId: string; healthId: string }> {
  const healthId = `MT-HID-${randomInt(1000, 9999)}-${randomInt(1000, 9999)}`;
  const claims: Record<string, unknown> = {
    health_id: healthId, holder_name: p.name, year_of_birth: p.yearOfBirth, age_band: ageBandOf(p.yearOfBirth),
    gender: p.gender ?? 'undisclosed', blood_group: p.bloodGroup ?? 'unknown', register_source: REGISTER_SOURCE,
    ...(p.emergencyContact ? { emergency_contact: p.emergencyContact } : {}),
  };
  const c = await sethu.issueCredential({ issuer_did: await regulatorDid(), schema_id: SCHEMA_IDS.healthId, holder_did: p.patientDid, claims });
  await q('INSERT INTO health_ids (credential_id, patient_did, health_id) VALUES ($1,$2,$3)', [c.credential_id, p.patientDid, healthId]);
  await audit('health_id_issue', { credential: c.credential_id });
  return { credentialId: c.credential_id, healthId };
}
