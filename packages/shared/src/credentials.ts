/**
 * Credential claim types — mirror of /schemas/*.schema.json.
 * All claim values are strings (decision 006). Change only through a contract PR.
 */

export const SCHEMA_IDS = {
  practitionerLicence: 'mt-practitioner-licence-v1',
  doctorAffiliation: 'mt-doctor-affiliation-v1',
  pharmacyLicence: 'mt-pharmacy-licence-v1',
  stockist: 'mt-stockist-v1',
  prescription: 'mt-rx-v1',
  batch: 'mt-batch-v1',
  bill: 'mt-bill-v1',
  delegation: 'mt-delegation-v1',
} as const;

export type SchemaId = (typeof SCHEMA_IDS)[keyof typeof SCHEMA_IDS];

export type DrugForm =
  | 'tablet' | 'capsule' | 'syrup' | 'injection' | 'drops' | 'ointment' | 'inhaler' | 'other';
export type DrugSchedule = 'OTC' | 'H' | 'H1' | 'X';
export type AgeBand = '0-5' | '6-12' | '13-17' | '18-59' | '60+';

/** Shown on every demo PractitionerLicence: the issuer is our seeded mock regulator, not a real council. */
export const DEMO_REGISTER_SOURCE = 'DEMO-SEED';

/**
 * mt-practitioner-licence-v1 · PractitionerLicence (T7).
 * Issued by the health regulator to the doctor's own DID. Proves the doctor is a registered
 * medical professional, independently of any hospital.
 */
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

/**
 * mt-doctor-affiliation-v1 · DoctorAffiliation (T6).
 * Issued by a hospital to the doctor's DID after it verifies the doctor's PractitionerLicence.
 * Proves current affiliation and prescribing rights at that hospital only.
 */
export interface DoctorAffiliationClaims {
  doctor_name: string;
  practitioner_reg_no: string;
  hospital_name: string;
  department?: string;
  designation: string;
  prescribing_rights: 'yes' | 'no';
}

/** mt-pharmacy-licence-v1 · PharmacyLicence */
export interface PharmacyLicenceClaims {
  pharmacy_name: string;
  drug_licence_no: string;
  gstin: string;
  address?: string;
}

/** mt-stockist-v1 · AuthorisedStockist (issued by a manufacturer to a pharmacy) */
export interface AuthorisedStockistClaims {
  manufacturer_name: string;
  pharmacy_name: string;
  pharmacy_licence_no: string;
  product_scope: string; // 'all' or comma-separated generics
  territory?: string;
}

/** mt-rx-v1 · Prescription (issued by a hospital) */
export interface PrescriptionClaims {
  rx_id: string;
  hospital_name: string;
  prescriber_name: string;
  prescriber_reg_no: string;
  /** DID of the doctor who authorised this prescription (always disclosed). */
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
  /** ISO 8601 UTC time of the doctor's passkey authorisation. */
  issued_at: string;
  /** sha256 hex of the canonical content (rx-hash.ts); signed by the doctor's passkey and DID proof. */
  content_hash: string;
  /** 32-byte hex salt inside content_hash; never disclosed to pharmacies. */
  content_salt: string;
  /** Id of the stored doctor authorisation record. */
  doctor_authz_id: string;
}

/** mt-batch-v1 · MedicineBatch */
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

/** One line of a bill's `items` claim (JSON-encoded array in the claim). */
export interface BillItem {
  name: string;
  qty: number;
  unit_price: string; // "62.00"
  serials?: string[];
}

/** mt-bill-v1 · MedicalBill */
export interface MedicalBillClaims {
  bill_no: string;
  issuer_type: 'hospital' | 'pharmacy';
  issuer_name: string;
  bill_date: string; // YYYY-MM-DD
  issued_at: string; // ISO 8601 UTC — evidence of sale time
  amount_total: string; // "248.00"
  gstin: string;
  gst_amount?: string;
  items?: string; // JSON.stringify(BillItem[])
  batch_nos?: string; // "PX22,SR13"
  patient_name?: string;
  diagnosis_code?: string;
  pdf_cid?: string;
}

/** mt-delegation-v1 · CareDelegation (stretch) */
export interface CareDelegationClaims {
  delegate_did: string;
  scope: 'refill' | 'pickup';
  rx_id: string;
  max_uses: string;
  granted_by_name?: string;
}

export interface ClaimsBySchema {
  'mt-practitioner-licence-v1': PractitionerLicenceClaims;
  'mt-doctor-affiliation-v1': DoctorAffiliationClaims;
  'mt-pharmacy-licence-v1': PharmacyLicenceClaims;
  'mt-stockist-v1': AuthorisedStockistClaims;
  'mt-rx-v1': PrescriptionClaims;
  'mt-batch-v1': MedicineBatchClaims;
  'mt-bill-v1': MedicalBillClaims;
  'mt-delegation-v1': CareDelegationClaims;
}

/* ---------- revocation reasons (docs/11) ---------- */

export const REVOCATION_REASONS = {
  'mt-practitioner-licence-v1': ['licence_suspended', 'removed_from_register', 'not_renewed', 'issued_in_error'],
  'mt-pharmacy-licence-v1': ['licence_suspended', 'licence_cancelled'],
  'mt-doctor-affiliation-v1': ['doctor_left', 'prescribing_withdrawn', 'doctor_suspended_by_hospital'],
  'mt-stockist-v1': ['agreement_ended', 'diversion_suspected', 'counterfeit_suspected', 'non_compliance'],
  'mt-rx-v1': ['used_up', 'cancelled_by_doctor', 'issued_in_error'],
  'mt-batch-v1': ['quality_recall', 'formulation_discontinued', 'regulatory_ban'],
  'mt-bill-v1': ['bill_cancelled', 'refunded'],
  'mt-delegation-v1': ['withdrawn_by_patient'],
} as const satisfies Record<SchemaId, readonly string[]>;

export type RevocationReason = (typeof REVOCATION_REASONS)[SchemaId][number];

/** Public reasons are shown to everyone (patients need them); restricted ones only to the regulator and the affected party. */
export const PUBLIC_REVOCATION_SCHEMAS: readonly SchemaId[] = ['mt-batch-v1'];

/**
 * Licence status shown on the doctor identity page. Practitioner licence revocations are public
 * as a status (anyone can see "suspended"); the free-text reason stays restricted.
 */
export type PractitionerLicenceStatus = 'active' | 'suspended' | 'revoked' | 'expired' | 'unknown';

/* ---------- encoding helpers (decision 006) ---------- */

export const encodeList = (values: string[]): string => values.join(',');
export const decodeList = (value: string | undefined): string[] =>
  value ? value.split(',').map((v) => v.trim()).filter(Boolean) : [];

export const encodeItems = (items: BillItem[]): string => JSON.stringify(items);
export const decodeItems = (value: string | undefined): BillItem[] =>
  value ? (JSON.parse(value) as BillItem[]) : [];

export const toMoney = (rupees: number): string => rupees.toFixed(2);
export const toDecimalString = (n: number): string => String(n);
