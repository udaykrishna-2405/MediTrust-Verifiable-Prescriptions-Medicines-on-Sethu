/**
 * Purpose → disclosure map (docs/06 §7). The backend rejects a response that discloses
 * anything outside this list; the vault pre-selects exactly these claims.
 * Non-disclosable claims of a schema are always revealed and are not listed here.
 */
import { SCHEMA_IDS, type SchemaId } from './credentials';

export const PURPOSES = ['dispense', 'doctor-licence'] as const;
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
  /** T3: patient → pharmacy. The diagnosis never leaves the vault. */
  dispense: {
    schemaId: SCHEMA_IDS.prescription,
    disclose: [
      'drug_generic', 'strength', 'form', 'dosage', 'quantity_total', 'max_per_fill',
      'patient_name', 'age_band', 'weight_kg', 'prescriber_name', 'prescriber_reg_no',
    ],
    forbidden: ['diagnosis', 'pdf_cid', 'content_salt'],
    labelKey: 'purpose.dispense',
  },
  /** T1: doctor → patient, the live "Confirm in person" check from the Doctor Identity QR. */
  'doctor-licence': {
    schemaId: SCHEMA_IDS.practitionerLicence,
    disclose: ['qualification', 'specialty', 'photo_cid'],
    forbidden: ['registration_date'],
    labelKey: 'purpose.doctorLicence',
  },
};

/** True if `disclose` is allowed for the purpose (subset of the rule, nothing forbidden). */
export function isDisclosureAllowed(purpose: Purpose, disclose: readonly string[]): boolean {
  const rule = DISCLOSURE[purpose];
  return disclose.every((c) => rule.disclose.includes(c) && !rule.forbidden.includes(c));
}
