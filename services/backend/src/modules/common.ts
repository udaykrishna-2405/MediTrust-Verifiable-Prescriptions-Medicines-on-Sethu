/** Shared lookups used by several modules. */
import type { LicenceCheck } from '@meditrust/shared';
import { one, q } from '../db';
import { sethu } from '../sethu';
import { fail } from '../util/http';

export const nowIso = (): string => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
export const money = (n: number): string => (Math.round(n * 100) / 100).toFixed(2);
export const endOfDay = (date: string): string => `${date}T23:59:59Z`;
export const addDays = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

export function ageBandOf(yearOfBirth: number): '0-5' | '6-12' | '13-17' | '18-59' | '60+' {
  const age = new Date().getUTCFullYear() - yearOfBirth;
  return age <= 5 ? '0-5' : age <= 12 ? '6-12' : age <= 17 ? '13-17' : age <= 59 ? '18-59' : '60+';
}

export async function accountDid(role: string): Promise<string> {
  const r = await one<{ did: string }>('SELECT did FROM accounts WHERE role = $1 ORDER BY created_at LIMIT 1', [role]);
  if (!r) fail(503, 'SETHU_UNAVAILABLE', `No ${role} account — run the seed`);
  return r!.did;
}
export const regulatorDid = () => accountDid('regulator');

/** Display name for a DID: staff name / organisation, never a patient's name. */
export async function nameOfDid(did: string): Promise<string> {
  const r = await one<{ display_name: string | null; org_name: string | null; role: string }>('SELECT display_name, org_name, role FROM accounts WHERE did = $1 ORDER BY created_at LIMIT 1', [did]);
  if (!r) return 'Unknown issuer';
  if (r.role === 'patient') return 'Patient';
  return r.org_name ?? r.display_name ?? 'Unknown';
}

export interface LicenceRow {
  credential_id: string; licence_type: 'doctor' | 'lab' | 'pharmacy' | 'manufacturer'; holder_did: string; holder_name: string;
  licence_no: string; authority: string; qualification: string | null; specialty: string | null; photo_ref: string | null;
  address: string | null; gstin: string | null; register_source: string; status: string; status_reason: string | null; valid_until: string; created_at: string;
}

/** Latest licence of a DID (optionally of a type), with its status re-read from Sethu. */
export async function licenceOf(did: string, type?: string): Promise<LicenceRow | undefined> {
  const row = await one<LicenceRow>(
    `SELECT *, to_char(valid_until, 'YYYY-MM-DD') AS valid_until FROM licences WHERE holder_did = $1 ${type ? 'AND licence_type = $2' : ''} ORDER BY created_at DESC LIMIT 1`,
    type ? [did, type] : [did]);
  if (!row) return undefined;
  try {
    const { status } = await sethu.getCredentialStatus(row.credential_id);
    if (status !== row.status) {
      await q('UPDATE licences SET status = $2 WHERE credential_id = $1', [row.credential_id, status]);
      row.status = status;
    }
  } catch { /* keep the cached status if Sethu is briefly unreachable */ }
  return row;
}

export async function licenceCheck(did: string, type?: string): Promise<LicenceCheck> {
  const l = await licenceOf(did, type);
  if (!l) return { did, found: false, status: 'unknown', checkedAt: new Date().toISOString() };
  return {
    did, found: true, licenceType: l.licence_type, holderName: l.holder_name, licenceNo: l.licence_no, authority: l.authority,
    status: l.status as LicenceCheck['status'], registerSource: l.register_source, validUntil: l.valid_until, checkedAt: new Date().toISOString(),
  };
}

export async function logStatusChange(p: {
  credentialId: string; schemaId: string; issuerDid: string; action: 'revoked' | 'suspended' | 'reinstated';
  reasonCode: string; reasonText: string; visibility: 'public' | 'restricted'; by?: string;
}): Promise<void> {
  await q(`INSERT INTO status_changes (credential_id, schema_id, issuer_did, issuer_name, action, reason_code, reason_text, visibility, changed_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [p.credentialId, p.schemaId, p.issuerDid, await nameOfDid(p.issuerDid), p.action, p.reasonCode, p.reasonText, p.visibility, p.by ?? null]);
}
