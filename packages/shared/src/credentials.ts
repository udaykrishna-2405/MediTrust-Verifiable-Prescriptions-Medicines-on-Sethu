/**
 * Credential claim types — mirror of /schemas/*.schema.json.
 * All claim values are strings (decision 006). Change only through a contract PR.
 */

export const SCHEMA_IDS = {
  doctorLicence: 'mt-doctor-licence-v1',
  pharmacyLicence: 'mt-pharmacy-licence-v1',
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

/** mt-doctor-licence-v1 · PractitionerLicence */
export interface PractitionerLicenceClaims {
  name: string;
  photo_cid?: string;
  qualification: string;
  specialty?: string;
  council: string;
  reg_no: string;
}

/** mt-pharmacy-licence-v1 · PharmacyLicence */
export interface PharmacyLicenceClaims {
  pharmacy_name: string;
  drug_licence_no: string;
  gstin: string;
  address?: string;
}

/** mt-rx-v1 · Prescription */
export interface PrescriptionClaims {
  rx_id: string;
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
  bill_date: string; // YYYY-MM-DD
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
  'mt-doctor-licence-v1': PractitionerLicenceClaims;
  'mt-pharmacy-licence-v1': PharmacyLicenceClaims;
  'mt-rx-v1': PrescriptionClaims;
  'mt-batch-v1': MedicineBatchClaims;
  'mt-bill-v1': MedicalBillClaims;
  'mt-delegation-v1': CareDelegationClaims;
}

/* ---------- encoding helpers (decision 006) ---------- */

export const encodeList = (values: string[]): string => values.join(',');
export const decodeList = (value: string | undefined): string[] =>
  value ? value.split(',').map((v) => v.trim()).filter(Boolean) : [];

export const encodeItems = (items: BillItem[]): string => JSON.stringify(items);
export const decodeItems = (value: string | undefined): BillItem[] =>
  value ? (JSON.parse(value) as BillItem[]) : [];

export const toMoney = (rupees: number): string => rupees.toFixed(2);
export const toDecimalString = (n: number): string => String(n);
