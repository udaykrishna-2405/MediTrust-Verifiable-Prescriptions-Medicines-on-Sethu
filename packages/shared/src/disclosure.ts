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
  'doctor-licence',
  'doctor-affiliation',
  'rx-authorisation',
  'affiliation-onboarding',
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
    forbidden: ['diagnosis', 'pdf_cid', 'content_salt'],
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
  /** Live doctor identity check from the permanent Doctor Identity QR (T7). Holder: doctor. */
  'doctor-licence': {
    schemaId: SCHEMA_IDS.practitionerLicence,
    disclose: ['qualification', 'specialty', 'photo_cid'],
    forbidden: ['registration_date'],
    labelKey: 'purpose.doctorLicence',
  },
  /** Same live check, second credential: where the doctor works (T6). Holder: doctor. */
  'doctor-affiliation': {
    schemaId: SCHEMA_IDS.doctorAffiliation,
    disclose: ['department', 'designation'],
    forbidden: [],
    labelKey: 'purpose.doctorAffiliation',
  },
  /**
   * The doctor's DID proof for one prescription: a presentation of the PractitionerLicence whose
   * nonce is the prescription content_hash and whose audience is the issuing hospital DID.
   * Only always-disclosed fields (name, reg no, council, register source).
   */
  'rx-authorisation': {
    schemaId: SCHEMA_IDS.practitionerLicence,
    disclose: [],
    forbidden: ['registration_date', 'qualification', 'specialty', 'photo_cid'],
    labelKey: 'purpose.rxAuthorisation',
  },
  /** Hospital verifies the doctor's licence before issuing a DoctorAffiliation. */
  'affiliation-onboarding': {
    schemaId: SCHEMA_IDS.practitionerLicence,
    disclose: ['registration_date', 'qualification', 'specialty', 'photo_cid'],
    forbidden: [],
    labelKey: 'purpose.affiliationOnboarding',
  },
};

/** True if `disclose` is allowed for the purpose (subset of the rule, nothing forbidden). */
export function isDisclosureAllowed(purpose: Purpose, disclose: readonly string[]): boolean {
  const rule = DISCLOSURE[purpose];
  return disclose.every((c) => rule.disclose.includes(c) && !rule.forbidden.includes(c));
}
