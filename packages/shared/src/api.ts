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

/* ---------- prescriptions ---------- */
export const CreatePrescriptionSchema = z.object({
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
  /** Output of navigator.credentials.get() serialised by @simplewebauthn/browser. */
  passkeyAssertion: z.record(z.unknown()),
});
export const CreatePrescriptionResultSchema = z.object({
  rxId: z.string().uuid(),
  credentialId: z.string(),
  pdfCid: z.string().optional(),
  paperUrl: z.string().url().optional(),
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

/* ---------- presentation broker ---------- */
export const CreatePresentationRequestSchema = z.object({ purpose: PurposeSchema });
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
    .object({ rxId: z.string().uuid(), quantityTotal: z.number().int(), quantityLeft: z.number().int(), maxPerFill: z.number().int() })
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
export const PackResultSchema = z.enum(['genuine', 'recalled', 'expired', 'already_dispensed', 'suspected_clone', 'invalid']);
export const PackVerifyResultSchema = z.object({
  result: PackResultSchema,
  serial: z.string().optional(),
  batch: BatchInfoSchema.optional(),
  sale: z.object({ pharmacyName: z.string(), soldAt: isoDateTime }).optional(),
  recall: z.object({ reason: z.string(), recalledAt: isoDateTime }).optional(),
});
export const StockReceiveSchema = z.object({ batchNo: z.string(), quantity: z.number().int().positive() });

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

/* ---------- recalls ---------- */
export const CreateRecallSchema = z.object({
  batchNo: z.string(),
  reason: z.string().min(3),
  severity: z.enum(['low', 'high', 'critical']),
});
export const RecallSchema = CreateRecallSchema.extend({ brand: z.string(), recalledAt: isoDateTime });

/* ---------- licences ---------- */
export const LicenceSchema = z.object({
  credentialId: z.string(),
  type: z.enum(['doctor', 'pharmacy']),
  holderDid: did,
  subjectName: z.string(),
  status: z.enum(['active', 'suspended', 'expired']),
  validUntil: isoDate,
});
export const CreateDoctorLicenceSchema = z.object({
  holderDid: did,
  name: z.string(),
  qualification: z.string(),
  specialty: z.string().optional(),
  council: z.string(),
  regNo: z.string(),
  photoBase64: z.string().optional(),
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
export const SuspendLicenceSchema = z.object({ reason: z.string().min(3) });

/* ---------- doctor checks (F6) ---------- */
export const DoctorCheckSessionSchema = z.object({
  sessionId: z.string().uuid(),
  qr: z.string(),
  url: z.string().url(),
  expiresAt: isoDateTime,
});
export const DoctorCheckSessionStatusSchema = z.object({
  sessionId: z.string().uuid(),
  pendingChecks: z.array(z.object({ checkId: z.string().uuid(), createdAt: isoDateTime })),
});
export const StartDoctorCheckSchema = z.object({ sessionId: z.string().uuid() });
export const DoctorCheckSchema = z.object({
  checkId: z.string().uuid(),
  status: z.enum(['pending', 'verified', 'failed', 'expired']),
  doctor: z
    .object({
      name: z.string(),
      photoDataUrl: z.string().optional(),
      qualification: z.string(),
      specialty: z.string().optional(),
      council: z.string(),
    })
    .optional(),
});

/* ---------- reports, regulator ---------- */
export const ReportSchema = z.object({
  kind: z.enum(['doctor', 'pack']),
  ref: z.string(),
  note: z.string().max(500).optional(),
  geo: GeoSchema.optional(),
});
export const AlertSchema = z.object({
  id: z.string(),
  kind: z.enum(['clone', 'doctor_report', 'pack_report', 'volume', 'stock_mismatch']),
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
export type DoctorCheck = z.infer<typeof DoctorCheckSchema>;
export type DoctorCheckSession = z.infer<typeof DoctorCheckSessionSchema>;
export type Alert = z.infer<typeof AlertSchema>;
export type StockVsSalesRow = z.infer<typeof StockVsSalesRowSchema>;
