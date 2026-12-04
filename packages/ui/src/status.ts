/**
 * One meaning per status, in every app. Map any backend status/outcome to a tone and a
 * human label here — never pick colours per screen.
 */
export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral';

interface StatusInfo { tone: Tone; label: string }

export const STATUS: Record<string, StatusInfo> = {
  // licences (T1, T2) and credentials
  active: { tone: 'ok', label: 'Active' },
  suspended: { tone: 'bad', label: 'Suspended' },
  revoked: { tone: 'bad', label: 'Revoked' },
  cancelled: { tone: 'bad', label: 'Cancelled' },
  expired: { tone: 'bad', label: 'Expired' },
  unknown: { tone: 'bad', label: 'Not found' },
  // prescriptions (T3)
  valid: { tone: 'ok', label: 'Valid' },
  issued: { tone: 'ok', label: 'Ready to use' },
  not_dispensed: { tone: 'ok', label: 'Not dispensed yet' },
  partly_dispensed: { tone: 'warn', label: 'Partly dispensed' },
  used_up: { tone: 'bad', label: 'Used up' },
  prescriber_licence_inactive: { tone: 'warn', label: "Doctor's licence inactive" },
  authorisation_invalid: { tone: 'bad', label: 'Doctor approval invalid' },
  invalid: { tone: 'bad', label: 'Not valid' },
  // packs and batches (T4)
  genuine: { tone: 'ok', label: 'Genuine' },
  recalled: { tone: 'bad', label: 'Recalled' },
  already_dispensed: { tone: 'bad', label: 'Already dispensed elsewhere' },
  suspected_clone: { tone: 'bad', label: 'Suspected copy' },
  // live checks and requests
  verified: { tone: 'ok', label: 'Verified' },
  pending: { tone: 'info', label: 'Waiting' },
  failed: { tone: 'bad', label: 'Failed' },
  declined: { tone: 'bad', label: 'Declined' },
};

export function statusInfo(status: string): StatusInfo {
  return STATUS[status] ?? { tone: 'neutral', label: humanize(status) };
}

/** Labels for verification check names returned by the backend (docs/05, backend README). */
export const CHECK_LABELS: Record<string, string> = {
  signature: 'Signature is genuine',
  issuer_approved: 'Issuer is approved on Sethu',
  not_revoked: 'Not revoked',
  nonce: 'Fresh request (no replay)',
  audience: 'Meant for this verifier',
  schema_matches: 'Right kind of credential',
  disclosure_allowed: 'Only allowed details shared',
  verifier_licensed: 'Pharmacy licence active',
  not_expired: 'Not expired',
  not_cancelled: 'Not cancelled',
  refills_left: 'Quantity left',
  doctor_passkey: "Doctor's passkey approval matches",
  prescriber_licence_active: "Doctor's licence active",
  merkle_proof: 'Pack belongs to this batch',
  batch_not_revoked: 'Batch not recalled',
  not_already_sold: 'Pack not sold before',
};

export function checkLabel(name: string): string {
  return CHECK_LABELS[name] ?? humanize(name);
}

export function humanize(s: string): string {
  const t = s.replace(/[_-]+/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
