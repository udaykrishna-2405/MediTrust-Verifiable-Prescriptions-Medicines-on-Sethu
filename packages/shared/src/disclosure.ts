/**
 * Purpose → disclosure map. The backend rejects a presentation that discloses anything outside
 * this list; the vault pre-selects exactly these claims. Non-disclosable (always-shown) claims of
 * a schema are not listed here.
 */
import { SCHEMA_IDS, type SchemaId } from './credentials';

export const PURPOSES = [
  'patient-identity', 'dispense', 'run-test', 'report-to-doctor', 'claim-insurer', 'claim-employer', 'doctor-licence',
] as const;
export type Purpose = (typeof PURPOSES)[number];

export interface DisclosureRule {
  schemaId: SchemaId;
  /** Selectively disclosable claims the verifier receives. */
  disclose: readonly string[];
  /** Claims that must never be disclosed for this purpose, even if the vault offers them. */
  forbidden: readonly string[];
  /** Who may ask (role of the verifier). */
  verifierRoles: readonly string[];
  /** Human label for consent screens. */
  label: string;
}

const ORDER_MEDICINE = ['drug_generic', 'strength', 'form', 'dosage', 'quantity_total', 'max_per_fill'];

export const DISCLOSURE: Record<Purpose, DisclosureRule> = {
  /** T0: patient → doctor at the consultation (identity check before writing an order). */
  'patient-identity': {
    schemaId: SCHEMA_IDS.healthId,
    disclose: ['age_band', 'year_of_birth', 'gender', 'blood_group'],
    forbidden: ['emergency_contact'],
    verifierRoles: ['doctor'],
    label: 'Show your health ID to the doctor',
  },
  /** T2: patient → pharmacy. The diagnosis never leaves the vault. */
  dispense: {
    schemaId: SCHEMA_IDS.order,
    disclose: [...ORDER_MEDICINE, 'patient_name', 'health_id', 'age_band', 'weight_kg'],
    forbidden: ['diagnosis', 'content_salt', 'tests', 'test_notes'],
    verifierRoles: ['pharmacist'],
    label: 'Get your medicine',
  },
  /** T2: patient → lab. */
  'run-test': {
    schemaId: SCHEMA_IDS.order,
    disclose: ['tests', 'test_notes', 'patient_name', 'health_id', 'age_band'],
    forbidden: ['diagnosis', 'content_salt', ...ORDER_MEDICINE],
    verifierRoles: ['lab'],
    label: 'Get your test done',
  },
  /** T3: patient → doctor (report review or follow-up). */
  'report-to-doctor': {
    schemaId: SCHEMA_IDS.record,
    disclose: ['patient_name', 'order_id', 'tests', 'result_summary', 'report_ref', 'report_sha256', 'items', 'batch_nos'],
    forbidden: ['total_amount', 'gst_amount', 'gstin'],
    verifierRoles: ['doctor'],
    label: 'Show your report or medicines to a doctor',
  },
  /** T3: patient → insurer (claim). Money and what was bought, not the result text. */
  'claim-insurer': {
    schemaId: SCHEMA_IDS.record,
    disclose: ['patient_name', 'order_id', 'tests', 'items', 'total_amount', 'gst_amount', 'gstin'],
    forbidden: ['result_summary', 'report_ref', 'report_sha256', 'batch_nos'],
    verifierRoles: ['insurer'],
    label: 'Claim insurance',
  },
  /** T3: patient → employer (reimbursement). Only the amount, no medical detail. */
  'claim-employer': {
    schemaId: SCHEMA_IDS.record,
    disclose: ['patient_name', 'total_amount', 'gst_amount', 'gstin'],
    forbidden: ['tests', 'result_summary', 'report_ref', 'report_sha256', 'items', 'batch_nos', 'order_id'],
    verifierRoles: ['employer'],
    label: 'Claim reimbursement from your employer',
  },
  /** T1: doctor → patient, the live "Confirm in person" check from the Doctor Identity QR. */
  'doctor-licence': {
    schemaId: SCHEMA_IDS.licence,
    disclose: ['qualification', 'specialty', 'photo_ref', 'photo_sha256'],
    forbidden: ['address', 'gstin'],
    verifierRoles: ['public'],
    label: 'Prove you are a licensed doctor',
  },
};

/** True if `disclose` is allowed for the purpose (subset of the rule, nothing forbidden). */
export function isDisclosureAllowed(purpose: Purpose, disclose: readonly string[]): boolean {
  const rule = DISCLOSURE[purpose];
  return disclose.every((c) => rule.disclose.includes(c) && !rule.forbidden.includes(c));
}
