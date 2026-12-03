/**
 * Purpose → disclosure map (docs/06 §7). The backend rejects a response that discloses
 * anything outside this list; the vault pre-selects exactly these claims.
 * Non-disclosable claims of a schema are always revealed and are not listed here.
 */
import { SCHEMA_IDS, type SchemaId } from './credentials';

export const PURPOSES = [
  'dispense',
  'claim-insurer',
  'claim-employer',
  'claim-gst',
  'doctor-check',
] as const;
export type Purpose = (typeof PURPOSES)[number];

export interface DisclosureRule {
  schemaId: SchemaId;
  /** Selectively disclosable claims the verifier receives. */
  disclose: readonly string[];
  /** Claims that must never be disclosed for this purpose, even if the vault offers them. */
  forbidden: readonly string[];
  /** Human label for consent screens (i18n key suffix). */
  labelKey: string;
}

export const DISCLOSURE: Record<Purpose, DisclosureRule> = {
  dispense: {
    schemaId: SCHEMA_IDS.prescription,
    disclose: [
      'drug_generic', 'strength', 'form', 'dosage', 'quantity_total', 'max_per_fill',
      'patient_name', 'age_band', 'weight_kg', 'prescriber_name', 'prescriber_reg_no',
    ],
    forbidden: ['diagnosis', 'pdf_cid'],
    labelKey: 'purpose.dispense',
  },
  'claim-insurer': {
    schemaId: SCHEMA_IDS.bill,
    disclose: ['items', 'patient_name', 'diagnosis_code', 'batch_nos'],
    forbidden: ['pdf_cid'],
    labelKey: 'purpose.claimInsurer',
  },
  'claim-employer': {
    schemaId: SCHEMA_IDS.bill,
    disclose: [],
    forbidden: ['items', 'diagnosis_code', 'batch_nos', 'patient_name', 'pdf_cid'],
    labelKey: 'purpose.claimEmployer',
  },
  'claim-gst': {
    schemaId: SCHEMA_IDS.bill,
    disclose: ['gst_amount'],
    forbidden: ['items', 'diagnosis_code', 'batch_nos', 'patient_name', 'pdf_cid'],
    labelKey: 'purpose.claimGst',
  },
  'doctor-check': {
    schemaId: SCHEMA_IDS.doctorAffiliation,
    disclose: ['doctor_name', 'photo_cid', 'qualification', 'specialty', 'council'],
    forbidden: [],
    labelKey: 'purpose.doctorCheck',
  },
};

/** True if `disclose` is allowed for the purpose (subset of the rule, nothing forbidden). */
export function isDisclosureAllowed(purpose: Purpose, disclose: readonly string[]): boolean {
  const rule = DISCLOSURE[purpose];
  return disclose.every((c) => rule.disclose.includes(c) && !rule.forbidden.includes(c));
}
