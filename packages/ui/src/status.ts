/**
 * One meaning per status, in every app. Map any backend status/outcome to a tone and a
 * human label here — never pick colours per screen.
 */
export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral';

interface StatusInfo { tone: Tone; label: string }

export const STATUS: Record<string, StatusInfo> = {
  // any credential (live status from Sethu): licences T1, orders T2, records T3, batches T4
  active: { tone: 'ok', label: 'Active' },
  suspended: { tone: 'warn', label: 'Suspended' },
  revoked: { tone: 'bad', label: 'Revoked' },
  cancelled: { tone: 'bad', label: 'Cancelled' },
  expired: { tone: 'bad', label: 'Expired' },
  unknown: { tone: 'bad', label: 'Not found' },
  // doctor orders (T2)
  valid: { tone: 'ok', label: 'Valid' },
  issued: { tone: 'ok', label: 'Ready to use' },
  not_filled: { tone: 'ok', label: 'Nothing given yet' },
  partly_filled: { tone: 'warn', label: 'Partly given' },
  used_up: { tone: 'bad', label: 'Used up' },
  doctor_licence_inactive: { tone: 'warn', label: "Doctor's licence inactive" },
  authorisation_invalid: { tone: 'bad', label: 'Doctor approval invalid' },
  invalid: { tone: 'bad', label: 'Not valid' },
  // packs and batches (T4)
  genuine: { tone: 'ok', label: 'Genuine' },
  on_hold: { tone: 'warn', label: 'On quality hold' },
  recalled: { tone: 'bad', label: 'Recalled' },
  already_dispensed: { tone: 'bad', label: 'Already sold elsewhere' },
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
  // Sethu POST /v1/verify checks (names as Sethu returns them)
  format: 'Credential is well-formed',
  signature: 'Signature is genuine',
  issuer_did_active: 'Issuer identity is active',
  issuer_approved: 'Issuer is approved on Sethu',
  schema_match: 'Matches the registered schema',
  validity_period: 'Within its validity period',
  revocation_status: 'Not revoked',
  suspension_status: 'Not suspended',
  holder_binding: 'Presented by its owner',
  // MediTrust checks (backend README)
  nonce: 'Fresh request (no replay)',
  audience: 'Meant for this verifier',
  schema_matches: 'Right kind of credential',
  disclosure_allowed: 'Only allowed details shared',
  verifier_licensed: 'Verifier licence active',
  fills_left: 'Quantity left on the order',
  test_open: 'Test not yet reported',
  doctor_approval: "Doctor's approval matches",
  doctor_licence_active: "Doctor's licence active",
  merkle_proof: 'Pack belongs to this batch',
  batch_status: 'Batch not recalled or on hold',
  batch_received: 'Pharmacy received this batch from the maker',
  not_already_sold: 'Pack not sold before',
};

export function checkLabel(name: string): string {
  return CHECK_LABELS[name] ?? humanize(name);
}

export function humanize(s: string): string {
  const t = s.replace(/[_-]+/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
