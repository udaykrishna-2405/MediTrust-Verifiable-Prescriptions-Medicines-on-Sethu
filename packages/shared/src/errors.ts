/** Error codes returned as { error: { code, message } }. Apps switch on `code`. */
export const ERROR_CODES = {
  // generic
  VALIDATION_FAILED: 'Request body or query failed validation',
  UNAUTHENTICATED: 'Missing or invalid session token',
  FORBIDDEN: 'Your role cannot do this',
  NOT_FOUND: 'Not found',
  RATE_LIMITED: 'Too many requests, try again shortly',
  INTERNAL_ERROR: 'Something went wrong on the server — try again',
  // Sethu (mapped from the Sethu error codes in the Team Guide)
  SETHU_UNAVAILABLE: 'Sethu did not respond — try again in a moment',
  SETHU_REJECTED: 'Sethu rejected the request',
  SETHU_QUOTA_EXCEEDED: 'Our Sethu team quota is used up',
  SCHEMA_NOT_APPROVED: 'This schema is not approved on Sethu yet',
  ISSUER_NOT_APPROVED: 'This DID is not an approved issuer for the schema yet',
  // auth (email + password, then passkey)
  LOGIN_FAILED: 'Email or password is wrong',
  EMAIL_TAKEN: 'An account with this email already exists — sign in instead',
  PENDING_SESSION_EXPIRED: 'Sign-in took too long — start again',
  PASSKEY_SETUP_REQUIRED: 'Set up a passkey first — open Profile and tap “Set up passkey”',
  PASSKEY_REQUIRED: 'Confirm with your passkey to sign',
  PASSKEY_INVALID: 'Passkey confirmation failed',
  PASSKEY_NOT_BOUND: 'This passkey is not registered to your doctor DID',
  // licences (T1)
  LICENCE_MISSING: 'No licence on this DID',
  LICENCE_INACTIVE: 'Licence is suspended, revoked or expired',
  NOT_ISSUER: 'Only the issuer of a credential can revoke or suspend it — file a report instead',
  NOT_SUSPENDED: 'Only a suspended credential can be reinstated',
  HEALTH_ID_REQUIRED: 'Verify the patient\'s health ID card before writing an order',
  // doctor orders (T2)
  DRAFT_EXPIRED: 'This draft expired — review and sign again',
  DRAFT_ALREADY_USED: 'This draft was already signed',
  AUTHORISATION_MISMATCH: 'The passkey signature does not match this order',
  WEIGHT_REQUIRED: 'Weight is required for children under 13',
  ORDER_TOKEN_INVALID: 'This order QR is not recognised',
  ORDER_USED_UP: 'This order has nothing left to fill',
  ORDER_EXPIRED: 'This order has expired',
  ORDER_CANCELLED: 'This order was cancelled by the doctor',
  ORDER_REVOKED: 'This order is revoked on Sethu',
  WRONG_ORDER_TYPE: 'This is a test order, not a medicine order (or the other way round)',
  QUANTITY_EXCEEDS_LIMIT: 'Quantity exceeds max per fill or quantity left',
  PRESCRIBER_REVIEW_REQUIRED: 'Doctor\'s licence became inactive after issue — pharmacist review required',
  PRESCRIBER_LICENCE_BLOCKS_SCHEDULE: 'Doctor\'s licence is inactive — H1 and X drugs cannot be dispensed',
  DOCTOR_CHECK_DECLINED: 'The doctor did not approve this check',
  // presentations
  REQUEST_EXPIRED: 'This QR has expired — ask for a new one',
  REQUEST_ALREADY_USED: 'This QR was already used',
  DISCLOSURE_NOT_ALLOWED: 'This verifier asked for more than its purpose allows',
  WRONG_SCHEMA: 'This credential is not what the verifier asked for',
  VERIFIER_NOT_LICENSED: 'This verifier has no active licence',
  // batches and packs (T4)
  BATCH_EXISTS: 'Batch number already exists',
  BATCH_NOT_RECEIVED: 'This pharmacy holds no batch credential for this batch',
  BATCH_ALREADY_DISPATCHED: 'This batch has already been sent to that pharmacy',
  PACK_INVALID: 'Pack code is not part of any signed batch',
  PACK_RECALLED: 'This batch has been recalled or discontinued by the manufacturer',
  PACK_ON_HOLD: 'This batch is on quality hold',
  PACK_EXPIRED: 'This pack has expired',
  PACK_ALREADY_SOLD: 'This pack was already dispensed elsewhere',
  MAKER_NOT_LICENSED: 'This manufacturer has no active licence — do not accept the stock',
  FILE_NOT_FOUND: 'File not found',
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

export interface ApiError {
  error: { code: ErrorCode; message: string };
}
