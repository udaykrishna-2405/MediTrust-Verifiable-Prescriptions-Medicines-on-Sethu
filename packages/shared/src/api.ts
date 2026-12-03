/**
 * Request / response schemas for the backend HTTP API.
 * Mirrors contracts/openapi.yaml — change both in the same PR.
 */
import { z } from 'zod';
import { PURPOSES } from './disclosure';

/* ---------- primitives ---------- */
const money = z.string().regex(/^\d+\.\d{2}$/, 'Use rupees with 2 decimals, e.g. "62.00"');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const isoDateTime = z.string().datetime();
const did = z.string().min(8);

export const RoleSchema = z.enum([
  'patient', 'doctor', 'hospital_admin', 'pharmacist', 'insurer', 'regulator', 'manufacturer',
]);
export const PurposeSchema = z.enum(PURPOSES);
export const AgeBandSchema = z.enum(['0-5', '6-12', '13-17', '18-59', '60+']);
export const DrugFormSchema = z.enum(['tablet', 'capsule', 'syrup', 'injection', 'drops', 'ointment', 'inhaler', 'other']);
export const DrugScheduleSchema = z.enum(['OTC', 'H', 'H1', 'X']);
export const GeoSchema = z.object({ lat: z.number(), lng: z.number() });

/* ---------- system ---------- */
export const HealthSchema = z.object({
  status: z.literal('ok'),
  setuMode: z.enum(['live', 'mock']),
  version: z.string(),
});

/* ---------- auth ---------- */
export const OtpRequestSchema = z.object({ phone: z.string().regex(/^\+91\d{10}$/, 'E.164, e.g. +919876543210') });
export const OtpVerifySchema = OtpRequestSchema.extend({ otp: z.string().regex(/^\d{6}$/) });
export const StaffLoginSchema = z.object({ email: z.string().email(), password: z.string().min(8) });
export const UserSchema = z.object({
  id: z.string(),
  role: RoleSchema,
  displayName: z.string(),
  did: did.optional(),
  orgDid: did.optional(),
  orgName: z.string().optional(),
});
export const AuthSessionSchema = z.object({ token: z.string(), user: UserSchema, isNewPatient: z.boolean().optional() });

/* ---------- prescriptions (two steps: draft → doctor authorises with passkey; decision 008) ---------- */
const hex64 = z.string().regex(/^[0-9a-f]{64}$/);

/** Step 1 body. The backend validates, fixes issued_at and salt, and returns the content hash to sign. */
export const PrescriptionDraftSchema = z.object({
  patientDid: did,
  patient: z.object({
    name: z.string().min(1),
    ageBand: AgeBandSchema,
    weightKg: z.number().positive().max(300).optional(),
  }),
  diagnosis: z.string().optional(),
  drug: z.object({
    generic: z.string().min(1),
    strength: z.string().min(1),
    form: DrugFormSchema,
    dosage: z.string().min(1),
    quantityTotal: z.number().int().positive(),
    maxPerFill: z.number().int().positive(),
    schedule: DrugScheduleSchema,
  }),
  validDays: z.number().int().min(1).max(90).optional(),
});
/** Step 1 result. The doctor app shows `summary` and the short hash, then calls navigator.credentials.get(webauthnOptions). */
export const PrescriptionDraftResultSchema = z.object({
  draftId: z.string().uuid(),
  contentHash: hex64,
  /** First 8 hex chars, shown to the doctor as "Signing prescription 3f9a…". */
  contentHashShort: z.string().length(8),
  issuedAt: isoDateTime,
  issuerDid: did,
  prescriberDid: did,
  /** Human summary of what is being signed (drug, strength, dosage, quantity, patient name). */
  summary: z.array(z.object({ label: z.string(), value: z.string() })),
  /** PublicKeyCredentialRequestOptionsJSON; challenge = base64url(32 raw bytes of contentHash). */
  webauthnOptions: z.record(z.unknown()),
  expiresAt: isoDateTime,
});
/** Step 2 body. */
export const AuthorisePrescriptionSchema = z.object({
  draftId: z.string().uuid(),
  /** Output of navigator.credentials.get() serialised by @simplewebauthn/browser. */
  passkeyAssertion: z.record(z.unknown()),
});
export const CreatePrescriptionResultSchema = z.object({
  rxId: z.string().uuid(),
  credentialId: z.string(),
  contentHash: hex64,
  doctorAuthzId: z.string(),
  /** `mt:rx:` QR string for the unique Prescription Verification QR. */
  rxQr: z.string(),
  /** verify-web URL `/r/<payload>` printed under the QR. */
  verifyUrl: z.string().url(),
  pdfCid: z.string().optional(),
  paperUrl: z.string().url().optional(),
});
/** Kept for one release so old imports compile; the endpoint now takes AuthorisePrescriptionSchema. */
export const CreatePrescriptionSchema = AuthorisePrescriptionSchema;

/** The stored doctor authorisation for one prescription (GET /api/doctor-authorisations/{id}). */
export const DoctorAuthorisationSchema = z.object({
  id: z.string(),
  contentHash: hex64,
  prescriberDid: did,
  hospitalDid: did,
  authorisedAt: isoDateTime,
  passkey: z.object({
    credentialId: z.string(),
    /** WebAuthn assertion fields, base64url. clientDataJSON.challenge must equal the content hash. */
    authenticatorData: z.string(),
    clientDataJSON: z.string(),
    signature: z.string(),
    /** COSE public key registered to the doctor's DID, base64url. */
    publicKey: z.string(),
  }),
  /** VP-JWT from the doctor's DID: PractitionerLicence, nonce = contentHash, audience = hospitalDid. */
  didProof: z.string(),
  licenceCredentialId: z.string(),
  affiliationCredentialId: z.string(),
});
export const RxStatusSchema = z.enum(['issued', 'partly_dispensed', 'used_up', 'expired', 'cancelled']);
export const PrescriptionSummarySchema = z.object({
  rxId: z.string().uuid(),
  drugGeneric: z.string(),
  schedule: DrugScheduleSchema,
  quantityTotal: z.number().int(),
  quantityLeft: z.number().int(),
  status: RxStatusSchema,
  createdAt: isoDateTime,
});

/* ---------- prescription verification QR (public) ---------- */
export const RxVerifyOutcomeSchema = z.enum([
  'valid', // authentic, authorised, not revoked, refills left
  'used_up',
  'expired',
  'cancelled',
  'prescriber_licence_inactive', // doctor's licence suspended/revoked since issue — pharmacist review
  'authorisation_invalid', // passkey or DID proof does not match the content hash
  'invalid', // unknown token or bad signature
]);
export const RxVerifyResultSchema = z.object({
  outcome: RxVerifyOutcomeSchema,
  checks: z.array(z.object({ name: z.string(), ok: z.boolean(), detail: z.string().optional() })),
  hospital: z.object({ did, name: z.string() }).optional(),
  prescriber: z
    .object({
      did,
      name: z.string(),
      regNo: z.string(),
      council: z.string(),
      licenceStatus: z.enum(['active', 'suspended', 'revoked', 'expired', 'unknown']),
      registerSource: z.string(),
    })
    .optional(),
  authorisation: z
    .object({ authorisedAt: isoDateTime, contentHashShort: z.string(), passkeyVerified: z.boolean(), didProofVerified: z.boolean() })
    .optional(),
  /** Public dispensing status: no drug, quantity, diagnosis or patient. */
  dispensing: z
    .object({ status: z.enum(['not_dispensed', 'partly_dispensed', 'used_up']), fills: z.number().int(), lastDispensedAt: isoDateTime.optional() })
    .optional(),
  validUntil: isoDate.optional(),
});

/* ---------- vault ---------- */
export const VaultCredentialSchema = z.object({
  credentialId: z.string(),
  schemaId: z.string(),
  credentialType: z.string(),
  issuerDid: did,
  issuerName: z.string(),
  /** Raw SD-JWT / VC-JWT string as issued by Setu. */
  credential: z.string(),
  /** Decoded claims (all of them — this is the holder's own copy). */
  claims: z.record(z.string()),
  receivedAt: isoDateTime,
  validUntil: isoDate.optional(),
  pdf: z.object({ cid: z.string(), key: z.string() }).optional(),
});
export const VaultAckSchema = z.object({ credentialIds: z.array(z.string()).min(1) });
/** A presentation request routed to this patient because a pharmacy scanned their Prescription QR. */
export const VaultInboxItemSchema = z.object({
  requestId: z.string().uuid(),
  purpose: z.string(),
  verifierName: z.string(),
  /** Credential the request is about (the prescription behind the scanned QR). */
  credentialId: z.string(),
  expiresAt: isoDateTime,
});

/* ---------- presentation broker ---------- */
export const CreatePresentationRequestSchema = z.object({
  purpose: PurposeSchema,
  /**
   * Token from a scanned Prescription Verification QR (purpose = dispense). The request is pushed
   * to that prescription holder's vault inbox instead of the patient scanning a `req` QR.
   */
  rxToken: z.string().optional(),
});
export const RequestStatusSchema = z.enum(['pending', 'responded', 'verified', 'failed', 'expired']);
export const CheckSchema = z.object({ name: z.string(), ok: z.boolean(), detail: z.string().optional() });
export const VerificationResultSchema = z.object({
  pass: z.boolean(),
  checks: z.array(CheckSchema),
  disclosed: z.record(z.string()),
  schemaId: z.string(),
  credentialId: z.string(),
  issuer: z.object({ did, name: z.string() }),
  rx: z
    .object({
      rxId: z.string().uuid(),
      quantityTotal: z.number().int(),
      quantityLeft: z.number().int(),
      maxPerFill: z.number().int(),
      prescriberDid: did,
      /** Passkey challenge and DID-proof nonce both equal the credential's content_hash. */
      doctorAuthorisationValid: z.boolean(),
      prescriberLicenceStatus: z.enum(['active', 'suspended', 'revoked', 'expired', 'unknown']),
      /** True when the licence became inactive after issue: H1/X blocked, others need pharmacist review. */
      prescriberReviewRequired: z.boolean(),
    })
    .optional(),
  errorCode: z.string().optional(),
});
export const PresentationRequestSchema = z.object({
  requestId: z.string().uuid(),
  purpose: PurposeSchema,
  audience: z.string(),
  nonce: z.string(),
  requestedClaims: z.array(z.string()),
  acceptedSchemas: z.array(z.string()),
  verifier: z.object({
    name: z.string(),
    did: z.string(),
    role: RoleSchema,
    licence: z.object({ type: z.enum(['pharmacy', 'none']), status: z.enum(['active', 'suspended', 'expired', 'none']) }),
  }),
  status: RequestStatusSchema,
  expiresAt: isoDateTime,
  /** `mt:req:` string to render as QR (present only in the create response). */
  qr: z.string().optional(),
  /** Present only for the verifier who created the request. */
  result: VerificationResultSchema.optional(),
});
export const RespondPresentationSchema = z.object({
  credentialId: z.string(),
  disclose: z.array(z.string()),
});

/* ---------- packs, batches, stock ---------- */
export const BatchInfoSchema = z.object({
  batchNo: z.string(),
  batchDid: did,
  credentialId: z.string(),
  brand: z.string(),
  generic: z.string(),
  strength: z.string().optional(),
  manufacturerName: z.string(),
  mfgDate: isoDate,
  expiryDate: isoDate,
  packCount: z.number().int(),
  status: z.enum(['active', 'recalled']),
});
export const CreateBatchSchema = z.object({
  brand: z.string(),
  generic: z.string(),
  strength: z.string().optional(),
  batchNo: z.string().regex(/^[A-Z0-9]{2,12}$/),
  mfgDate: isoDate,
  expiryDate: isoDate,
  mfgLicenceNo: z.string(),
  packCount: z.number().int().min(1).max(2000),
});
export const CreateBatchResultSchema = z.object({
  batch: BatchInfoSchema,
  merkleRoot: z.string().regex(/^[0-9a-f]{64}$/),
  manifestCid: z.string().optional(),
  packs: z.array(z.object({ serial: z.string(), qr: z.string(), url: z.string().url() })),
});
export const PackVerifySchema = z.object({
  qr: z.string(),
  context: z.enum(['public', 'dispense']),
  geo: GeoSchema.optional(),
});
export const PackResultSchema = z.enum([
  'genuine', 'recalled', 'banned', 'expired', 'already_dispensed', 'suspected_clone',
  'unauthorised_seller', // dispense context: pharmacy lacks an active AuthorisedStockist from this manufacturer
  'invalid',
]);
export const PackVerifyResultSchema = z.object({
  result: PackResultSchema,
  serial: z.string().optional(),
  batch: BatchInfoSchema.optional(),
  sale: z.object({ pharmacyName: z.string(), soldAt: isoDateTime }).optional(),
  revocation: z.object({ reasonCode: z.string(), reasonText: z.string(), revokedAt: isoDateTime }).optional(),
});
export const StockReceiveSchema = z.object({ batchNo: z.string(), quantity: z.number().int().positive() });
export const StockReturnSchema = z.object({
  batchNo: z.string(),
  quantity: z.number().int().positive(),
  reasonCode: z.enum(['quality_recall', 'formulation_discontinued', 'regulatory_ban', 'stockist_revoked', 'expired']),
});
export const ReturnListItemSchema = z.object({
  batchNo: z.string(),
  brand: z.string(),
  reasonCode: z.string(),
  reasonText: z.string(),
  quantityHeld: z.number().int(),
});

/* ---------- dispensing and bills ---------- */
export const LineItemSchema = z.object({
  name: z.string(),
  qty: z.number().int().positive(),
  unitPrice: money,
  serials: z.array(z.string()).default([]),
});
export const DispenseSchema = z.object({
  requestId: z.string().uuid(),
  quantity: z.number().int().positive(),
  lineItems: z.array(LineItemSchema).min(1),
  gstAmount: money,
  /** Required (true) when result.rx.prescriberReviewRequired; recorded in the audit chain. */
  pharmacistReviewedPrescriber: z.boolean().optional(),
});
export const DispenseResultSchema = z.object({
  dispenseId: z.string(),
  quantityLeft: z.number().int(),
  rxRevoked: z.boolean(),
  receiptCredentialId: z.string(),
  billNo: z.string(),
});
export const CreateBillSchema = z.object({
  patientDid: did,
  patientName: z.string().optional(),
  items: z.array(LineItemSchema).min(1),
  amountTotal: money,
  gstAmount: money,
  diagnosisCode: z.string().optional(),
});
export const CreateBillResultSchema = z.object({ billNo: z.string(), credentialId: z.string() });

/* ---------- revocation (docs/11) ---------- */
/** Body for every revoke / cancel endpoint. reasonCode must be one of REVOCATION_REASONS[schema]. */
export const RevokeSchema = z.object({ reasonCode: z.string(), reasonText: z.string().min(3).max(500) });
export const RevocationEntrySchema = z.object({
  credentialId: z.string(),
  schemaId: z.string(),
  issuerDid: did,
  issuerName: z.string(),
  reasonCode: z.string(),
  /** Present for public entries, or for the regulator / affected party. */
  reasonText: z.string().optional(),
  visibility: z.enum(['public', 'restricted']),
  revokedAt: isoDateTime,
});
export const CredentialStatusSchema = z.object({
  credentialId: z.string(),
  schemaId: z.string(),
  revoked: z.boolean(),
  revokedAt: isoDateTime.optional(),
  reasonCode: z.string().optional(),
  reasonText: z.string().optional(),
});

/* ---------- recalls and bans ---------- */
export const CreateRecallSchema = z.object({
  batchNo: z.string(),
  reasonCode: z.enum(['quality_recall', 'formulation_discontinued', 'regulatory_ban']),
  reasonText: z.string().min(3).max(500),
  severity: z.enum(['low', 'high', 'critical']),
});
export const RecallSchema = CreateRecallSchema.extend({ brand: z.string(), recalledAt: isoDateTime });
export const CreateBannedFormulationSchema = z.object({
  generic: z.string(),
  strength: z.string().optional(),
  reasonText: z.string().min(3).max(500),
  effectiveFrom: isoDate,
});
export const BannedFormulationSchema = CreateBannedFormulationSchema.extend({ id: z.string(), createdAt: isoDateTime });

/* ---------- pharmacy licences (government) ---------- */
export const LicenceSchema = z.object({
  credentialId: z.string(),
  type: z.literal('pharmacy'),
  holderDid: did,
  subjectName: z.string(),
  drugLicenceNo: z.string(),
  status: z.enum(['active', 'revoked', 'expired']),
  validUntil: isoDate,
});
export const CreatePharmacyLicenceSchema = z.object({
  holderDid: did,
  pharmacyName: z.string(),
  drugLicenceNo: z.string(),
  gstin: z.string().regex(/^[0-9A-Z]{15}$/),
  address: z.string().optional(),
  validUntil: isoDate,
});

/* ---------- practitioner licences (regulator → doctor DID, T7) ---------- */
export const LicenceStatusSchema = z.enum(['active', 'suspended', 'revoked', 'expired', 'unknown']);
export const CreatePractitionerLicenceSchema = z.object({
  /** The doctor's own DID (one per doctor, created at onboarding). */
  holderDid: did,
  fullName: z.string(),
  regNo: z.string(),
  council: z.string(),
  registrationDate: isoDate,
  qualification: z.string(),
  specialty: z.string().optional(),
  photoBase64: z.string().optional(),
  validUntil: isoDate,
});
export const PractitionerLicenceSchema = z.object({
  credentialId: z.string(),
  holderDid: did,
  fullName: z.string(),
  regNo: z.string(),
  council: z.string(),
  status: LicenceStatusSchema,
  validUntil: isoDate,
  /** 'DEMO-SEED' while the issuer is our mock regulator. */
  registerSource: z.string(),
});

/* ---------- doctor affiliations (hospital → doctor DID, T6) ---------- */
/**
 * The hospital names the doctor by DID only. The backend asks the doctor's DID for a
 * PractitionerLicence presentation (purpose affiliation-onboarding) and copies name and reg no
 * from it; it refuses if the licence is missing or not active.
 */
export const CreateAffiliationSchema = z.object({
  holderDid: did,
  department: z.string().optional(),
  designation: z.string(),
  prescribingRights: z.enum(['yes', 'no']),
  validUntil: isoDate,
});
export const AffiliationSchema = z.object({
  credentialId: z.string(),
  holderDid: did,
  doctorName: z.string(),
  practitionerRegNo: z.string(),
  hospitalName: z.string(),
  designation: z.string(),
  prescribingRights: z.enum(['yes', 'no']),
  status: z.enum(['active', 'revoked', 'expired']),
  validUntil: isoDate,
});

/* ---------- authorised stockists (manufacturer) ---------- */
export const CreateStockistSchema = z.object({
  pharmacyDid: did,
  pharmacyName: z.string(),
  pharmacyLicenceNo: z.string(),
  productScope: z.string().default('all'),
  territory: z.string().optional(),
  validUntil: isoDate,
});
export const StockistSchema = z.object({
  credentialId: z.string(),
  manufacturerName: z.string(),
  pharmacyDid: did,
  pharmacyName: z.string(),
  productScope: z.string(),
  status: z.enum(['active', 'revoked', 'expired']),
  validUntil: isoDate,
});

/* ---------- doctor identity (permanent Doctor Identity QR, F6) ---------- */
/**
 * Public profile behind the permanent `mt:doc` QR. Status comes from the ledger revocation bit
 * where Setu exposes it, else from our revocation log (statusSource says which).
 * This proves the licence exists and is live, NOT that the person holding the QR is that doctor:
 * compare the photo, or press "Confirm in person" for a live check.
 */
export const DoctorProfileSchema = z.object({
  doctorDid: did,
  licence: z.object({
    status: LicenceStatusSchema,
    fullName: z.string(),
    regNo: z.string(),
    council: z.string(),
    qualification: z.string(),
    specialty: z.string().optional(),
    photoDataUrl: z.string().optional(),
    registerSource: z.string(),
    validUntil: isoDate,
  }),
  affiliations: z.array(
    z.object({
      hospitalName: z.string(),
      department: z.string().optional(),
      designation: z.string(),
      prescribingRights: z.enum(['yes', 'no']),
      status: z.enum(['active', 'revoked', 'expired']),
    }),
  ),
  statusSource: z.enum(['ledger', 'revocation_log']),
  checkedAt: isoDateTime,
});
/** Live check: proves the doctor's device is present now (fresh presentations bound to a nonce). */
export const StartDoctorCheckSchema = z.object({ doctorDid: did });
export const PendingDoctorCheckSchema = z.object({ checkId: z.string().uuid(), createdAt: isoDateTime, expiresAt: isoDateTime });
export const DoctorCheckSchema = z.object({
  checkId: z.string().uuid(),
  status: z.enum(['pending', 'verified', 'failed', 'declined', 'expired']),
  /** Short code both screens show, so the patient knows the doctor in front of them approved. */
  matchCode: z.string().length(4),
  doctor: z
    .object({
      did,
      name: z.string(),
      photoDataUrl: z.string().optional(),
      regNo: z.string(),
      council: z.string(),
      qualification: z.string(),
      specialty: z.string().optional(),
      licenceStatus: LicenceStatusSchema,
      registerSource: z.string(),
      affiliations: z.array(z.object({ hospitalName: z.string(), department: z.string().optional(), designation: z.string() })),
    })
    .optional(),
});

/* ---------- reports, regulator ---------- */
export const ReportSchema = z.object({
  /** doctor / pack: public. pharmacy: patient with evidence pack, or manufacturer about a stockist. */
  kind: z.enum(['doctor', 'pack', 'pharmacy']),
  ref: z.string(),
  note: z.string().max(500).optional(),
  /** JSON-encoded evidence pack (docs/11 §6) when kind = pharmacy. */
  evidence: z.string().max(100_000).optional(),
  geo: GeoSchema.optional(),
});
export const ReviewItemSchema = z.object({
  id: z.string(),
  kind: z.enum(['doctor', 'pack', 'pharmacy']),
  ref: z.string(),
  reporterRole: z.enum(['public', 'patient', 'manufacturer', 'pharmacist']),
  note: z.string().optional(),
  hasEvidence: z.boolean(),
  evidenceValid: z.boolean().optional(),
  status: z.enum(['open', 'actioned', 'dismissed']),
  createdAt: isoDateTime,
});
export const AlertSchema = z.object({
  id: z.string(),
  kind: z.enum(['clone', 'doctor_report', 'pack_report', 'pharmacy_report', 'stockist_revoked', 'practitioner_licence_revoked', 'volume', 'stock_mismatch']),
  ref: z.string(),
  detail: z.string(),
  createdAt: isoDateTime,
  geo: GeoSchema.optional(),
});
export const StockVsSalesRowSchema = z.object({
  pharmacyDid: did,
  pharmacyName: z.string(),
  batchNo: z.string(),
  received: z.number().int(),
  verifiedSold: z.number().int(),
  gap: z.number().int(),
});
export const AuditVerifySchema = z.object({ ok: z.boolean(), length: z.number().int(), brokenAtSeq: z.number().int().optional() });

/* ---------- inferred types ---------- */
export type Role = z.infer<typeof RoleSchema>;
export type User = z.infer<typeof UserSchema>;
export type AuthSession = z.infer<typeof AuthSessionSchema>;
export type CreatePrescription = z.infer<typeof CreatePrescriptionSchema>;
export type PrescriptionDraft = z.infer<typeof PrescriptionDraftSchema>;
export type PrescriptionDraftResult = z.infer<typeof PrescriptionDraftResultSchema>;
export type AuthorisePrescription = z.infer<typeof AuthorisePrescriptionSchema>;
export type DoctorAuthorisation = z.infer<typeof DoctorAuthorisationSchema>;
export type RxVerifyResult = z.infer<typeof RxVerifyResultSchema>;
export type VaultInboxItem = z.infer<typeof VaultInboxItemSchema>;
export type PractitionerLicence = z.infer<typeof PractitionerLicenceSchema>;
export type CreatePractitionerLicence = z.infer<typeof CreatePractitionerLicenceSchema>;
export type DoctorProfile = z.infer<typeof DoctorProfileSchema>;
export type PendingDoctorCheck = z.infer<typeof PendingDoctorCheckSchema>;
export type CreatePrescriptionResult = z.infer<typeof CreatePrescriptionResultSchema>;
export type PrescriptionSummary = z.infer<typeof PrescriptionSummarySchema>;
export type VaultCredential = z.infer<typeof VaultCredentialSchema>;
export type PresentationRequest = z.infer<typeof PresentationRequestSchema>;
export type RespondPresentation = z.infer<typeof RespondPresentationSchema>;
export type VerificationResult = z.infer<typeof VerificationResultSchema>;
export type BatchInfo = z.infer<typeof BatchInfoSchema>;
export type CreateBatch = z.infer<typeof CreateBatchSchema>;
export type CreateBatchResult = z.infer<typeof CreateBatchResultSchema>;
export type PackVerify = z.infer<typeof PackVerifySchema>;
export type PackVerifyResult = z.infer<typeof PackVerifyResultSchema>;
export type Dispense = z.infer<typeof DispenseSchema>;
export type DispenseResult = z.infer<typeof DispenseResultSchema>;
export type CreateBill = z.infer<typeof CreateBillSchema>;
export type Recall = z.infer<typeof RecallSchema>;
export type Licence = z.infer<typeof LicenceSchema>;
export type Affiliation = z.infer<typeof AffiliationSchema>;
export type Stockist = z.infer<typeof StockistSchema>;
export type RevocationEntry = z.infer<typeof RevocationEntrySchema>;
export type CredentialStatus = z.infer<typeof CredentialStatusSchema>;
export type BannedFormulation = z.infer<typeof BannedFormulationSchema>;
export type ReviewItem = z.infer<typeof ReviewItemSchema>;
export type DoctorCheck = z.infer<typeof DoctorCheckSchema>;
export type Alert = z.infer<typeof AlertSchema>;
export type StockVsSalesRow = z.infer<typeof StockVsSalesRowSchema>;
