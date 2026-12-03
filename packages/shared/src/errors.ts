/** Error codes returned as { error: { code, message } }. Apps switch on `code`. */
export const ERROR_CODES = {
  // generic
  VALIDATION_FAILED: 'Request body or query failed validation',
  UNAUTHENTICATED: 'Missing or invalid session token',
  FORBIDDEN: 'Your role cannot do this',
  NOT_FOUND: 'Not found',
  RATE_LIMITED: 'Too many requests, try again shortly',
  SETU_UNAVAILABLE: 'Setu sandbox did not respond',
  // auth
  OTP_INVALID: 'OTP is wrong or expired',
  PASSKEY_REQUIRED: 'Confirm with your passkey to sign',
  PASSKEY_INVALID: 'Passkey confirmation failed',
  // issuance
  AFFILIATION_REVOKED: 'This doctor is no longer authorised by the hospital to prescribe',
  LICENCE_REVOKED: 'Pharmacy licence is suspended or cancelled',
  LICENCE_EXPIRED: 'Licence has expired',
  NOT_ISSUER: 'Only the issuer of a credential can revoke it — file a report instead',
  WEIGHT_REQUIRED: 'Weight is required for children under 13',
  // presentations
  REQUEST_EXPIRED: 'This QR has expired — ask for a new one',
  REQUEST_ALREADY_USED: 'This QR was already used',
  DISCLOSURE_NOT_ALLOWED: 'This verifier asked for more than its purpose allows',
  WRONG_SCHEMA: 'This credential is not what the verifier asked for',
  VERIFIER_NOT_LICENSED: 'This pharmacy is not licensed',
  // prescriptions and dispensing
  RX_USED_UP: 'Prescription has no refills left',
  RX_EXPIRED: 'Prescription has expired',
  RX_CANCELLED: 'Prescription was cancelled by the doctor',
  RX_REVOKED: 'Prescription is revoked on Setu',
  QUANTITY_EXCEEDS_LIMIT: 'Quantity exceeds max per fill or quantity left',
  // packs and batches
  PACK_INVALID: 'Pack code is not part of any signed batch',
  PACK_RECALLED: 'This batch has been recalled',
  PACK_EXPIRED: 'This pack has expired',
  PACK_ALREADY_SOLD: 'This pack was already dispensed elsewhere',
  FORMULATION_BANNED: 'This formulation is banned by the regulator',
  NOT_AUTHORISED_STOCKIST: 'This pharmacy is not an authorised stockist for this manufacturer',
  BATCH_EXISTS: 'Batch number already exists',
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

export interface ApiError {
  error: { code: ErrorCode; message: string };
}
