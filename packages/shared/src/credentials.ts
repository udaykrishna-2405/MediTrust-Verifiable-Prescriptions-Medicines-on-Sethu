/**
 * Credential claim types — mirror of /schemas/*.schema.json (contract v1.0, decisions 010, 011).
 * Five credentials. Change only through a contract PR.
 *
 *   T0 Health ID card   Government   → Patient → Doctor (identity at the consultation)
 *   T1 Licence          Government   → Doctor / Lab / Pharmacy / Manufacturer DID → anyone
 *   T2 Doctor order     Doctor DID   → Patient → Pharmacy (medicine) or Lab (test)
 *   T3 Records          Lab/Pharmacy → Patient (report, receipt); Manufacturer → Pharmacy (invoice)
 *   T4 Medicine batch   Manufacturer → Pharmacy (plus a Sethu asset per batch)
 *
 * Sethu allows whole numbers up to 2^53 − 1 in claims, so counts are numbers; money stays a
 * string ("62.00").
 */

export const SCHEMA_IDS = {
  healthId: 'sudophish-healthid-v1',
  licence: 'sudophish-licence-v1',
  order: 'sudophish-order-v1',
  record: 'sudophish-record-v1',
  batch: 'sudophish-batch-v1',
} as const;

export type SchemaId = (typeof SCHEMA_IDS)[keyof typeof SCHEMA_IDS];

export type LicenceType = 'doctor' | 'lab' | 'pharmacy' | 'manufacturer';
export type OrderType = 'medicine' | 'test';
export type RecordType = 'test_report' | 'receipt' | 'invoice';
export type Gender = 'female' | 'male' | 'other' | 'undisclosed';
export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'unknown';
export type DrugForm =
  | 'tablet' | 'capsule' | 'syrup' | 'injection' | 'drops' | 'ointment' | 'inhaler' | 'other';
export type DrugSchedule = 'OTC' | 'H' | 'H1' | 'X';
export type AgeBand = '0-5' | '6-12' | '13-17' | '18-59' | '60+';

/** Shown on every demo licence: the issuer is our seeded mock regulator, not a real council. */
export const DEMO_REGISTER_SOURCE = 'DEMO-SEED';

/** T0 · sudophish-healthid-v1 · HealthIdCredential — Government → patient. Demo numbers only. */
export interface HealthIdClaims {
  health_id: string; // DEMO-HID-xxxx-xxxx, never a real ABHA number
  holder_name: string;
  year_of_birth?: number;
  age_band: AgeBand;
  gender?: Gender;
  blood_group?: BloodGroup;
  emergency_contact?: string;
  register_source: string; // 'DEMO-SEED'
}

/** T1 · sudophish-licence-v1 · LicenceCredential — Government → licensee's own DID. */
export interface LicenceClaims {
  licence_type: LicenceType;
  holder_name: string;
  licence_no: string;
  authority: string;
  qualification?: string;
  specialty?: string;
  address?: string;
  gstin?: string;
  photo_ref?: string;
  photo_sha256?: string;
  register_source: string; // 'DEMO-SEED' in the hackathon
}

/** T2 · sudophish-order-v1 · DoctorOrderCredential — the doctor's own DID → patient. */
export interface OrderClaims {
  order_id: string;
  order_type: OrderType;
  prescriber_name: string;
  prescriber_reg_no: string;
  issued_at: string; // ISO 8601 UTC of the doctor's approval
  patient_name: string;
  health_id?: string;
  age_band: AgeBand;
  weight_kg?: number;
  diagnosis?: string;
  // medicine orders
  drug_generic?: string;
  strength?: string;
  form?: DrugForm;
  dosage?: string;
  quantity_total?: number;
  max_per_fill?: number;
  schedule?: DrugSchedule;
  // test orders
  tests?: string[];
  test_notes?: string;
  // approval binding (order-hash.ts)
  content_hash: string;
  content_salt: string;
  doctor_authz_id: string;
}

/** T3 · sudophish-record-v1 · HealthRecordCredential — lab or pharmacy → patient; manufacturer → pharmacy (invoice). */
export interface RecordClaims {
  record_id: string;
  record_type: RecordType;
  issuer_name: string;
  order_id?: string;
  issued_at: string;
  patient_name?: string;
  tests?: string[];
  result_summary?: string;
  report_ref?: string;
  report_sha256?: string;
  items?: string[];
  batch_nos?: string[];
  buyer_name?: string;
  dispatch_id?: string;
  total_amount?: string;
  gst_amount?: string;
  gstin?: string;
}

/** T4 · sudophish-batch-v1 · MedicineBatchCredential — manufacturer → receiving pharmacy. */
export interface BatchClaims {
  batch_no: string;
  asset_id: string;
  dispatch_id: string;
  manufacturer_name: string;
  mfg_licence_no: string;
  brand: string;
  generic: string;
  strength?: string;
  formulation_version: string;
  mfg_date: string; // YYYY-MM-DD
  expiry_date: string; // YYYY-MM-DD
  serial_merkle_root: string; // 64 hex chars
  pack_count: number;
  dispatched_quantity: number;
}

export interface ClaimsBySchema {
  'sudophish-healthid-v1': HealthIdClaims;
  'sudophish-licence-v1': LicenceClaims;
  'sudophish-order-v1': OrderClaims;
  'sudophish-record-v1': RecordClaims;
  'sudophish-batch-v1': BatchClaims;
}

/* ---------- lifecycle reasons (schemas/registry.json): only the issuer acts ---------- */

/** Permanent. Sethu: POST /v1/credentials/{id}/revoke */
export const REVOCATION_REASONS = {
  'sudophish-healthid-v1': ['issued_in_error', 'identity_merged'],
  'sudophish-licence-v1': ['removed_from_register', 'licence_cancelled', 'issued_in_error'],
  'sudophish-order-v1': ['used_up', 'cancelled_by_doctor', 'issued_in_error'],
  'sudophish-record-v1': ['wrong_result_withdrawn', 'refunded', 'issued_in_error'],
  'sudophish-batch-v1': ['quality_recall', 'formulation_discontinued'],
} as const satisfies Record<SchemaId, readonly string[]>;

/** Reversible. Sethu: POST /v1/credentials/{id}/suspend, then /reinstate */
export const SUSPENSION_REASONS = {
  'sudophish-healthid-v1': ['under_review'],
  'sudophish-licence-v1': ['under_inquiry', 'renewal_pending'],
  'sudophish-order-v1': [],
  'sudophish-record-v1': ['under_review'],
  'sudophish-batch-v1': ['quality_hold'],
} as const satisfies Record<SchemaId, readonly string[]>;

export type RevocationReason = (typeof REVOCATION_REASONS)[SchemaId][number];
export type SuspensionReason = (typeof SUSPENSION_REASONS)[SchemaId][number];

/** Public reasons are shown to everyone (patients need them); others only to the regulator and the affected party. */
export const PUBLIC_REVOCATION_SCHEMAS: readonly SchemaId[] = ['sudophish-batch-v1'];

/** Live status of any credential, from Sethu GET /v1/credentials/{id}/status. */
export type CredentialStatusValue = 'active' | 'suspended' | 'revoked' | 'expired';

export const toMoney = (rupees: number): string => rupees.toFixed(2);
