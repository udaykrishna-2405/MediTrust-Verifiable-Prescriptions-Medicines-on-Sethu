/**
 * Credential claim types — mirror of /schemas/*.schema.json.
 * Four credentials, one per trust triangle (decision 009). All claim values are strings
 * (decision 006). Change only through a contract PR.
 *
 *   T1 Doctor licence    Government  → Doctor (own DID) → Hospital, pharmacy, patient
 *   T2 Pharmacy licence  Government  → Pharmacy         → Patient vault
 *   T3 Prescription      Hospital    → Patient          → Pharmacy
 *   T4 Medicine batch    Manufacturer→ Batch DID        → Patient, public, pharmacy
 */

export const SCHEMA_IDS = {
  practitionerLicence: 'mt-practitioner-licence-v1',
  pharmacyLicence: 'mt-pharmacy-licence-v1',
  prescription: 'mt-rx-v1',
  batch: 'mt-batch-v1',
} as const;

export type SchemaId = (typeof SCHEMA_IDS)[keyof typeof SCHEMA_IDS];

export type DrugForm =
  | 'tablet' | 'capsule' | 'syrup' | 'injection' | 'drops' | 'ointment' | 'inhaler' | 'other';
export type DrugSchedule = 'OTC' | 'H' | 'H1' | 'X';
export type AgeBand = '0-5' | '6-12' | '13-17' | '18-59' | '60+';

/** Shown on every demo licence: the issuer is our seeded mock regulator, not a real council. */
export const DEMO_REGISTER_SOURCE = 'DEMO-SEED';

/** T1 · mt-practitioner-licence-v1 · PractitionerLicence — Government → doctor's own DID. */
export interface PractitionerLicenceClaims {
  full_name: string;
  reg_no: string;
  council: string;
  registration_date: string; // YYYY-MM-DD
  qualification: string;
  specialty?: string;
  photo_cid?: string;
  register_source: string; // 'DEMO-SEED' in the hackathon
}

/** T2 · mt-pharmacy-licence-v1 · PharmacyLicence — Government → pharmacy DID. */
export interface PharmacyLicenceClaims {
  pharmacy_name: string;
  drug_licence_no: string;
  gstin: string;
  address?: string;
}

/** T3 · mt-rx-v1 · Prescription — Hospital → patient. The doctor approves it with a passkey first. */
export interface PrescriptionClaims {
  rx_id: string;
  hospital_name: string;
  prescriber_name: string;
  prescriber_reg_no: string;
  /** DID of the doctor who approved this prescription (always disclosed). */
  prescriber_did: string;
  drug_generic: string;
  strength: string;
  form: DrugForm;
  dosage: string;
  quantity_total: string; // decimal string
  max_per_fill: string; // decimal string
  schedule: DrugSchedule;
  patient_name: string;
  age_band: AgeBand;
  weight_kg?: string; // decimal string
  diagnosis?: string;
  pdf_cid?: string;
  /** ISO 8601 UTC time of the doctor's passkey approval. */
  issued_at: string;
  /** sha256 hex of the canonical content (rx-hash.ts); the doctor's passkey signed this value. */
  content_hash: string;
  /** 32-byte hex salt inside content_hash; never disclosed to pharmacies. */
  content_salt: string;
  /** Id of the stored doctor authorisation record. */
  doctor_authz_id: string;
}

/** T4 · mt-batch-v1 · MedicineBatch — Manufacturer → batch twin DID. */
export interface MedicineBatchClaims {
  batch_did: string;
  manufacturer_name: string;
  brand: string;
  generic: string;
  strength?: string;
  formulation_version: string;
  batch_no: string;
  mfg_date: string; // YYYY-MM-DD
  expiry_date: string; // YYYY-MM-DD
  mfg_licence_no: string;
  serial_merkle_root: string; // 64 hex chars
  pack_count: string; // decimal string
  manifest_cid?: string;
}

export interface ClaimsBySchema {
  'mt-practitioner-licence-v1': PractitionerLicenceClaims;
  'mt-pharmacy-licence-v1': PharmacyLicenceClaims;
  'mt-rx-v1': PrescriptionClaims;
  'mt-batch-v1': MedicineBatchClaims;
}

/* ---------- revocation reasons (docs/11): only the issuer revokes ---------- */

export const REVOCATION_REASONS = {
  'mt-practitioner-licence-v1': ['licence_suspended', 'removed_from_register', 'not_renewed', 'issued_in_error'],
  'mt-pharmacy-licence-v1': ['licence_suspended', 'licence_cancelled'],
  'mt-rx-v1': ['used_up', 'cancelled_by_doctor', 'issued_in_error'],
  'mt-batch-v1': ['quality_recall', 'formulation_discontinued'],
} as const satisfies Record<SchemaId, readonly string[]>;

export type RevocationReason = (typeof REVOCATION_REASONS)[SchemaId][number];

/** Public reasons are shown to everyone (patients need them); restricted ones only to the regulator and the affected party. */
export const PUBLIC_REVOCATION_SCHEMAS: readonly SchemaId[] = ['mt-batch-v1'];

/** Licence status shown on the Doctor Identity page and at the counter. */
export type PractitionerLicenceStatus = 'active' | 'suspended' | 'revoked' | 'expired' | 'unknown';

/* ---------- encoding helpers (decision 006) ---------- */

export const encodeList = (values: string[]): string => values.join(',');
export const decodeList = (value: string | undefined): string[] =>
  value ? value.split(',').map((v) => v.trim()).filter(Boolean) : [];

export const toMoney = (rupees: number): string => rupees.toFixed(2);
export const toDecimalString = (n: number): string => String(n);
