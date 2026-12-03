/**
 * Credential claim types — mirror of /schemas/*.schema.json.
 * All claim values are strings (decision 006). Change only through a contract PR.
 */

export const SCHEMA_IDS = {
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

/** mt-doctor-affiliation-v1 · DoctorAffiliation (issued by a hospital, which vets the doctor) */
export interface DoctorAffiliationClaims {
  doctor_name: string;
  photo_cid?: string;
  qualification: string;
  specialty?: string;
  council: string;
  reg_no: string;
  hospital_name: string;
  department?: string;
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
  'mt-pharmacy-licence-v1': ['licence_suspended', 'licence_cancelled'],
  'mt-doctor-affiliation-v1': ['doctor_left', 'doctor_suspended', 'registration_invalid'],
  'mt-stockist-v1': ['agreement_ended', 'diversion_suspected', 'counterfeit_suspected', 'non_compliance'],
  'mt-rx-v1': ['used_up', 'cancelled_by_doctor', 'issued_in_error'],
  'mt-batch-v1': ['quality_recall', 'formulation_discontinued', 'regulatory_ban'],
  'mt-bill-v1': ['bill_cancelled', 'refunded'],
  'mt-delegation-v1': ['withdrawn_by_patient'],
} as const satisfies Record<SchemaId, readonly string[]>;

export type RevocationReason = (typeof REVOCATION_REASONS)[SchemaId][number];

/** Public reasons are shown to everyone (patients need them); restricted ones only to the regulator and the affected party. */
export const PUBLIC_REVOCATION_SCHEMAS: readonly SchemaId[] = ['mt-batch-v1'];

/* ---------- encoding helpers (decision 006) ---------- */

export const encodeList = (values: string[]): string => values.join(',');
export const decodeList = (value: string | undefined): string[] =>
  value ? value.split(',').map((v) => v.trim()).filter(Boolean) : [];

export const encodeItems = (items: BillItem[]): string => JSON.stringify(items);
export const decodeItems = (value: string | undefined): BillItem[] =>
  value ? (JSON.parse(value) as BillItem[]) : [];

export const toMoney = (rupees: number): string => rupees.toFixed(2);
export const toDecimalString = (n: number): string => String(n);
