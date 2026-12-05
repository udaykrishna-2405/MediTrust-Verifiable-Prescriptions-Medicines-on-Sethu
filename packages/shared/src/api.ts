// GENERATED with contracts/openapi.yaml (v1.0.0) — request / response schemas for the backend API.
// The contract and this file are produced together, so they always match. Do not edit one alone:
// change the definition, regenerate both, then run `npm run gen:client`.
import { z } from 'zod';

export const ErrorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
export const MoneySchema = z.string().regex(/^\d+\.\d{2}$/);
export const Hex64Schema = z.string().regex(/^[0-9a-f]{64}$/);
export const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const RoleSchema = z.enum(['patient', 'doctor', 'lab', 'pharmacist', 'regulator', 'manufacturer']);
export const PurposeSchema = z.enum(['patient-identity', 'dispense', 'run-test', 'report-to-doctor', 'claim-insurer', 'claim-employer', 'doctor-licence']);
export const AgeBandSchema = z.enum(['0-5', '6-12', '13-17', '18-59', '60+']);
export const DrugFormSchema = z.enum(['tablet', 'capsule', 'syrup', 'injection', 'drops', 'ointment', 'inhaler', 'other']);
export const DrugScheduleSchema = z.enum(['OTC', 'H', 'H1', 'X']);
export const LicenceTypeSchema = z.enum(['doctor', 'lab', 'pharmacy', 'manufacturer']);
export const OrderTypeSchema = z.enum(['medicine', 'test']);
export const CredentialStatusValueSchema = z.enum(['active', 'suspended', 'revoked', 'expired']);
export const LicenceStatusSchema = z.enum(['active', 'suspended', 'revoked', 'expired', 'unknown']);
export const GeoSchema = z.object({ lat: z.number(), lng: z.number() });
/** One line of a verification checklist. Sethu's own checks keep their Sethu names. */
export const CheckSchema = z.object({ name: z.string(), ok: z.boolean(), detail: z.string().optional() });
export const LabelValueSchema = z.object({ label: z.string(), value: z.string() });
export const HealthSchema = z.object({ status: z.literal('ok'), sethuMode: z.enum(['live', 'mock']), version: z.string() });
export const GenderSchema = z.enum(['female', 'male', 'other', 'undisclosed']);
export const BloodGroupSchema = z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'unknown']);
/** Patient sign-up. Creates the patient's Sethu DID and the government issues a health ID card (T0) to it. */
export const RegisterPatientSchema = z.object({ email: z.string().email(), password: z.string().min(8).max(128), displayName: z.string().min(1).max(80), yearOfBirth: z.number().int().min(1900).max(2100), gender: GenderSchema.optional(), bloodGroup: BloodGroupSchema.optional(), emergencyContact: z.string().max(120).optional() });
export const LoginSchema = z.object({ email: z.string().email(), password: z.string().min(1).max(128) });
/** Every staff member acts through their own DID (doctor) or their organisation's DID (lab, pharmacy, manufacturer, regulator). */
export const UserSchema = z.object({ id: z.string(), role: RoleSchema, displayName: z.string(), did: z.string().min(8).optional(), orgName: z.string().optional() });
/** Signed in: email + password, one step, every role. */
export const AuthResultSchema = z.object({ user: UserSchema, token: z.string() });
/** T1. Regulator issues a sudophish-licence-v1 credential. Doctors need qualification; labs, pharmacies and manufacturers need address and gstin. */
export const CreateLicenceSchema = z.object({ holderDid: z.string().min(8), licenceType: LicenceTypeSchema, holderName: z.string(), licenceNo: z.string(), authority: z.string(), qualification: z.string().optional(), specialty: z.string().optional(), address: z.string().optional(), gstin: z.string().regex(/^[0-9A-Z]{15}$/).optional(), photoBase64: z.string().max(200000).optional(), validUntil: IsoDateSchema });
export const LicenceSchema = z.object({ credentialId: z.string(), holderDid: z.string().min(8), licenceType: LicenceTypeSchema, holderName: z.string(), licenceNo: z.string(), authority: z.string(), status: CredentialStatusValueSchema, statusReason: z.string().optional(), validUntil: IsoDateSchema, registerSource: z.string() });
/** Live licence status of any DID — behind the Trusted-by-MediTrust counter QR, and used by pharmacies to check makers and makers to check pharmacies. */
export const LicenceCheckSchema = z.object({ did: z.string().min(8), found: z.boolean(), licenceType: LicenceTypeSchema.optional(), holderName: z.string().optional(), licenceNo: z.string().optional(), authority: z.string().optional(), status: LicenceStatusSchema, registerSource: z.string().optional(), validUntil: IsoDateSchema.optional(), checkedAt: z.string().datetime() });
/** Permanent. reasonCode must be in the schema's revokeReasons (schemas/registry.json). */
export const RevokeSchema = z.object({ reasonCode: z.string(), reasonText: z.string().min(3).max(500) });
/** Reversible. reasonCode must be in the schema's suspendReasons (schemas/registry.json). */
export const SuspendSchema = z.object({ reasonCode: z.string(), reasonText: z.string().min(3).max(500) });
export const ReinstateSchema = z.object({ note: z.string().max(500).optional() });
export const CredentialStatusSchema = z.object({ credentialId: z.string(), schemaId: z.string(), status: CredentialStatusValueSchema, changedAt: z.string().datetime().optional(), reasonCode: z.string().optional(), reasonText: z.string().optional() });
/** Step 1. The doctor must first verify the patient's health ID (purpose patient-identity). medicine is required when orderType = medicine, test when orderType = test. */
export const OrderDraftSchema = z.object({ patientDid: z.string().min(8), identityRequestId: z.string().uuid(), orderType: OrderTypeSchema, patient: z.object({ name: z.string().min(1), ageBand: AgeBandSchema, weightKg: z.number().positive().max(300).optional() }), diagnosis: z.string().optional(), medicine: z.object({ generic: z.string().min(1), strength: z.string().min(1), form: DrugFormSchema, dosage: z.string().min(1), quantityTotal: z.number().int().min(1), maxPerFill: z.number().int().min(1), schedule: DrugScheduleSchema }).optional(), test: z.object({ tests: z.array(z.string()).min(1), notes: z.string().optional() }).optional(), validDays: z.number().int().min(1).max(90).optional() });
export const OrderDraftResultSchema = z.object({ draftId: z.string().uuid(), contentHash: Hex64Schema, contentHashShort: z.string().min(8).max(8), issuedAt: z.string().datetime(), issuerDid: z.string().min(8), summary: z.array(LabelValueSchema), expiresAt: z.string().datetime() });
/** Step 2. The signed-in doctor confirms the reviewed content hash; the backend seals the approval, re-checks the licence on Sethu, then issues from the doctor's DID. */
export const IssueOrderSchema = z.object({ draftId: z.string().uuid(), confirmContentHash: Hex64Schema });
export const IssueOrderResultSchema = z.object({ orderId: z.string().uuid(), credentialId: z.string(), orderType: OrderTypeSchema, contentHash: Hex64Schema, doctorAuthzId: z.string(), orderQr: z.string(), verifyUrl: z.string().url() });
export const DoctorAuthorisationSchema = z.object({ id: z.string(), contentHash: Hex64Schema, doctorDid: z.string().min(8), authorisedAt: z.string().datetime(), method: z.enum(['signed_in_confirmation']), seal: Hex64Schema, sealValid: z.boolean(), licenceCredentialId: z.string(), licenceStatusAtIssue: LicenceStatusSchema });
export const OrderSummarySchema = z.object({ orderId: z.string().uuid(), orderType: OrderTypeSchema, title: z.string(), quantityTotal: z.number().int().optional(), quantityLeft: z.number().int().optional(), status: z.enum(['issued', 'partly_filled', 'used_up', 'expired', 'cancelled']), createdAt: z.string().datetime() });
/** What anyone scanning the Order QR sees. Never the drug, tests, diagnosis or patient. */
export const OrderVerifyResultSchema = z.object({ outcome: z.enum(['valid', 'used_up', 'expired', 'cancelled', 'doctor_licence_inactive', 'authorisation_invalid', 'invalid']), checks: z.array(CheckSchema), orderType: OrderTypeSchema.optional(), doctor: z.object({ did: z.string().min(8), name: z.string(), regNo: z.string(), authority: z.string(), licenceStatus: LicenceStatusSchema, registerSource: z.string() }).optional(), authorisation: z.object({ authorisedAt: z.string().datetime(), contentHashShort: z.string(), approvalVerified: z.boolean() }).optional(), fill: z.object({ status: z.enum(['not_filled', 'partly_filled', 'used_up']), fills: z.number().int(), lastFilledAt: z.string().datetime().optional() }).optional(), validUntil: IsoDateSchema.optional() });
export const VaultCredentialSchema = z.object({ credentialId: z.string(), schemaId: z.string(), credentialType: z.string(), issuerDid: z.string().min(8), issuerName: z.string(), credential: z.string(), claims: z.record(z.string(), z.unknown()), receivedAt: z.string().datetime(), validUntil: IsoDateSchema.optional(), status: CredentialStatusValueSchema.optional(), report: z.object({ ref: z.string(), sha256: Hex64Schema, key: z.string() }).optional(), orderQr: z.string().optional(), orderState: z.string().optional(), verifyUrl: z.string().optional() });
export const VaultInboxItemSchema = z.object({ requestId: z.string().uuid(), purpose: PurposeSchema, verifierName: z.string(), credentialId: z.string().optional(), expiresAt: z.string().datetime() });
export const VaultAckSchema = z.object({ credentialIds: z.array(z.string()) });
/** Recall alerts come from matching batch_nos on the patient's receipts (T3) against revoked or held batches (T4). */
export const VaultAlertSchema = z.object({ alertId: z.string(), kind: z.enum(['recall', 'quality_hold', 'order_cancelled', 'doctor_licence_changed']), title: z.string(), detail: z.string(), credentialId: z.string().optional(), batchNo: z.string().optional(), createdAt: z.string().datetime() });
export const CreatePresentationRequestSchema = z.object({ purpose: PurposeSchema, orderToken: z.string().optional(), patientDid: z.string().min(8).optional(), recordToken: z.string().optional() });
export const RequestStatusSchema = z.enum(['pending', 'responded', 'verified', 'failed', 'expired']);
export const VerificationResultSchema = z.object({ pass: z.boolean(), checks: z.array(CheckSchema), disclosed: z.record(z.string(), z.unknown()), schemaId: z.string(), credentialId: z.string(), issuer: z.object({ did: z.string().min(8), name: z.string(), licenceStatus: LicenceStatusSchema }), order: z.object({ orderId: z.string().uuid(), orderType: OrderTypeSchema, quantityTotal: z.number().int().optional(), quantityLeft: z.number().int().optional(), maxPerFill: z.number().int().optional(), doctorAuthorisationValid: z.boolean(), doctorLicenceStatus: LicenceStatusSchema, prescriberReviewRequired: z.boolean() }).optional(), identity: z.object({ patientDid: z.string().min(8), healthId: z.string(), holderName: z.string() }).optional(), report: z.object({ ref: z.string(), sha256: Hex64Schema, key: z.string() }).optional(), errorCode: z.string().optional() });
export const PresentationRequestSchema = z.object({ requestId: z.string().uuid(), purpose: PurposeSchema, audience: z.string().min(8), nonce: z.string(), requestedClaims: z.array(z.string()), acceptedSchemas: z.array(z.string()), verifier: z.object({ name: z.string(), did: z.string().min(8), role: z.string(), licence: z.object({ type: z.enum(['doctor', 'lab', 'pharmacy', 'manufacturer', 'none']), status: z.enum(['active', 'suspended', 'revoked', 'expired', 'unknown', 'none']) }) }), status: RequestStatusSchema, expiresAt: z.string().datetime(), qr: z.string().optional(), order: z.object({ orderType: OrderTypeSchema, state: z.string(), title: z.string(), quantityTotal: z.number().int().optional(), quantityLeft: z.number().int().optional(), doctorName: z.string().optional() }).optional(), result: VerificationResultSchema.optional() });
export const RespondPresentationSchema = z.object({ credentialId: z.string(), disclose: z.array(z.string()) });
export const RespondPresentationResultSchema = z.object({ status: RequestStatusSchema, errorCode: z.string().optional() });
export const LineItemSchema = z.object({ name: z.string(), qty: z.number().int().min(1), unitPrice: MoneySchema, batchNo: z.string(), serials: z.array(z.string()).optional() });
/** Pharmacist dispenses against a verified request. Every batchNo must be a batch this pharmacy holds a credential for. */
export const DispenseSchema = z.object({ requestId: z.string().uuid(), quantity: z.number().int().min(1), lineItems: z.array(LineItemSchema).min(1), pharmacistReviewedPrescriber: z.boolean().optional() });
export const DispenseResultSchema = z.object({ dispenseId: z.string(), quantityLeft: z.number().int(), orderRevoked: z.boolean(), receiptCredentialId: z.string(), batchNos: z.array(z.string()) });
/** Lab finishes a test order: issues a T3 test_report to the patient and revokes the order (used_up). */
export const CreateTestReportSchema = z.object({ requestId: z.string().uuid(), tests: z.array(z.string()).min(1), resultSummary: z.string().min(1).max(1000), reportBase64: z.string().max(2000000).optional(), totalAmount: MoneySchema.optional(), gstAmount: MoneySchema.optional() });
export const TestReportResultSchema = z.object({ recordId: z.string().uuid(), credentialId: z.string(), orderRevoked: z.boolean(), reportRef: z.string().optional() });
export const BatchStatusSchema = z.enum(['active', 'on_hold', 'recalled']);
export const BatchInfoSchema = z.object({ batchNo: z.string(), assetId: z.string(), brand: z.string(), generic: z.string(), strength: z.string().optional(), formulationVersion: z.string(), manufacturerName: z.string(), mfgDate: IsoDateSchema, expiryDate: IsoDateSchema, packCount: z.number().int(), status: BatchStatusSchema });
/** Manufacturer creates a batch: pack serials, Merkle root, and a Sethu asset owned by the manufacturer. */
export const CreateBatchSchema = z.object({ brand: z.string(), generic: z.string(), strength: z.string().optional(), formulationVersion: z.string(), batchNo: z.string().regex(/^[A-Z0-9]{2,12}$/), mfgDate: IsoDateSchema, expiryDate: IsoDateSchema, mfgLicenceNo: z.string(), packCount: z.number().int().min(1).max(2000) });
export const CreateBatchResultSchema = z.object({ batch: BatchInfoSchema, merkleRoot: Hex64Schema, metadataHash: z.string().regex(/^0x[0-9a-f]{64}$/), packs: z.array(z.object({ serial: z.string(), qr: z.string(), url: z.string().url() })) });
/** Backend checks the pharmacy's licence (T1), transfers the Sethu asset to the pharmacy, issues the batch credential and an invoice (T3) to it. */
export const DispatchBatchSchema = z.object({ pharmacyDid: z.string().min(8), quantity: z.number().int().min(1), unitPrice: MoneySchema });
export const DispatchResultSchema = z.object({ dispatchId: z.string(), credentialId: z.string(), invoiceCredentialId: z.string(), pharmacyName: z.string(), assetOwnerDid: z.string().min(8) });
export const BatchHistoryEventSchema = z.object({ event: z.enum(['created', 'transferred', 'on_hold', 'released', 'recalled']), at: z.string().datetime(), fromDid: z.string().min(8).optional(), toDid: z.string().min(8).optional(), toName: z.string().optional(), note: z.string().optional() });
/** Received stock. The maker's licence is re-checked live on every read (triangle: pharmacy verifies manufacturer). */
export const StockItemSchema = z.object({ batchNo: z.string(), brand: z.string(), generic: z.string(), credentialId: z.string(), receivedQuantity: z.number().int(), status: BatchStatusSchema, expiryDate: IsoDateSchema, receivedAt: z.string().datetime(), maker: z.object({ did: z.string().min(8), name: z.string(), licenceStatus: LicenceStatusSchema }), invoice: z.object({ credentialId: z.string(), totalAmount: MoneySchema, status: CredentialStatusValueSchema, changedAt: z.string().datetime().optional(), reason: z.string().optional() }).optional() });
export const PackVerifySchema = z.object({ qr: z.string(), context: z.enum(['public', 'dispense']), geo: GeoSchema.optional() });
export const PackVerifyResultSchema = z.object({ result: z.enum(['genuine', 'recalled', 'on_hold', 'expired', 'already_dispensed', 'suspected_clone', 'invalid']), serial: z.string().optional(), batch: BatchInfoSchema.optional(), sale: z.object({ pharmacyName: z.string(), soldAt: z.string().datetime() }).optional(), revocation: z.object({ reasonCode: z.string(), reasonText: z.string(), at: z.string().datetime() }).optional() });
export const StockReturnSchema = z.object({ batchNo: z.string(), quantity: z.number().int().min(1), reasonCode: z.enum(['quality_recall', 'formulation_discontinued', 'expired']) });
export const ReturnListItemSchema = z.object({ batchNo: z.string(), brand: z.string(), reasonCode: z.string(), reasonText: z.string(), quantityHeld: z.number().int() });
export const RevocationEntrySchema = z.object({ credentialId: z.string(), schemaId: z.string(), issuerDid: z.string().min(8), issuerName: z.string(), action: z.enum(['revoked', 'suspended', 'reinstated']), reasonCode: z.string(), reasonText: z.string().optional(), visibility: z.enum(['public', 'restricted']), at: z.string().datetime() });
/** recall = revoke every batch credential (permanent); hold = suspend; release = reinstate. */
export const CreateRecallSchema = z.object({ batchNo: z.string(), action: z.enum(['recall', 'hold', 'release']), reasonCode: z.string(), reasonText: z.string().min(3).max(500), severity: z.enum(['low', 'high', 'critical']) });
export const RecallSchema = z.object({ batchNo: z.string(), brand: z.string(), action: z.enum(['recall', 'hold', 'release']), reasonCode: z.string(), reasonText: z.string(), severity: z.enum(['low', 'high', 'critical']), at: z.string().datetime(), pharmaciesNotified: z.number().int(), patientsNotified: z.number().int() });
/** Behind the permanent Doctor Identity QR. Proves the licence exists and is live, not that the person holding the QR is the doctor — compare the photo or run a live check. */
export const DoctorProfileSchema = z.object({ doctorDid: z.string().min(8), licence: z.object({ status: LicenceStatusSchema, holderName: z.string(), licenceNo: z.string(), authority: z.string(), qualification: z.string().optional(), specialty: z.string().optional(), photoDataUrl: z.string().optional(), registerSource: z.string(), validUntil: IsoDateSchema }), statusSource: z.enum(['sethu', 'mock']), checkedAt: z.string().datetime() });
export const StartDoctorCheckSchema = z.object({ doctorDid: z.string().min(8) });
export const PendingDoctorCheckSchema = z.object({ checkId: z.string().uuid(), matchCode: z.string().min(4).max(4), createdAt: z.string().datetime(), expiresAt: z.string().datetime() });
export const DoctorCheckSchema = z.object({ checkId: z.string().uuid(), status: z.enum(['pending', 'verified', 'failed', 'declined', 'expired']), matchCode: z.string().min(4).max(4), doctor: z.object({ did: z.string().min(8), name: z.string(), photoDataUrl: z.string().optional(), licenceNo: z.string(), authority: z.string(), qualification: z.string().optional(), specialty: z.string().optional(), licenceStatus: LicenceStatusSchema, registerSource: z.string() }).optional() });
export const RespondDoctorCheckSchema = z.object({ allow: z.boolean() });
export const ReportSchema = z.object({ kind: z.enum(['doctor', 'pack', 'pharmacy', 'lab']), ref: z.string(), note: z.string().max(500).optional(), evidence: z.string().max(100000).optional(), geo: GeoSchema.optional() });
export const AlertSchema = z.object({ id: z.string(), kind: z.enum(['clone', 'doctor_report', 'pack_report', 'pharmacy_report', 'lab_report', 'licence_suspended', 'licence_revoked', 'licence_reinstated', 'volume']), ref: z.string(), detail: z.string(), createdAt: z.string().datetime(), geo: GeoSchema.optional() });
export const StoredFileSchema = z.object({ ref: z.string(), sha256: Hex64Schema, mediaType: z.string(), ciphertextBase64: z.string() });
export const IssuedRecordSchema = z.object({ credentialId: z.string(), recordId: z.string().uuid(), recordType: z.enum(['test_report', 'receipt', 'invoice']), status: CredentialStatusValueSchema, batchNos: z.array(z.string()), totalAmount: MoneySchema.optional(), createdAt: z.string().datetime() });
export const InvoicePartySchema = z.object({ name: z.string(), did: z.string().min(8), licenceNo: z.string().optional(), gstin: z.string().optional(), address: z.string().optional() });
export const InvoiceLineSchema = z.object({ description: z.string(), batchNo: z.string(), expiryDate: IsoDateSchema, quantity: z.number().int().min(1), unitPrice: MoneySchema, amount: MoneySchema });
/** A manufacturer's GST invoice to a pharmacy (T3 record_type = invoice), ready to print. */
export const InvoiceSchema = z.object({ credentialId: z.string(), invoiceNo: z.string(), dispatchId: z.string(), issuedAt: z.string().datetime(), status: CredentialStatusValueSchema, statusReason: z.string().optional(), seller: InvoicePartySchema, buyer: InvoicePartySchema, lines: z.array(InvoiceLineSchema), subtotal: MoneySchema, gstRatePercent: z.string(), gstAmount: MoneySchema, total: MoneySchema, recordQr: z.string(), verifyUrl: z.string() });
/** A prescription or test order laid out for printing, with its Order QR. For the issuing doctor and the patient. */
export const PrescriptionPrintSchema = z.object({ orderId: z.string().uuid(), credentialId: z.string(), orderType: OrderTypeSchema, issuedAt: z.string().datetime(), validUntil: IsoDateSchema, status: z.string(), contentHashShort: z.string().min(8).max(8), doctor: z.object({ name: z.string(), regNo: z.string(), did: z.string().min(8), hospital: z.string().optional(), qualification: z.string().optional(), specialty: z.string().optional(), authority: z.string().optional(), address: z.string().optional() }), patient: z.object({ name: z.string(), ageBand: AgeBandSchema, healthId: z.string().optional(), weightKg: z.number().optional() }), diagnosis: z.string().optional(), medicine: z.object({ generic: z.string(), strength: z.string().optional(), form: z.string().optional(), dosage: z.string().optional(), quantityTotal: z.number().int().optional(), maxPerFill: z.number().int().optional(), schedule: z.string().optional() }).optional(), tests: z.array(z.string()).optional(), testNotes: z.string().optional(), given: z.object({ fills: z.number().int(), quantityLeft: z.number().int().optional() }).optional(), orderQr: z.string(), verifyUrl: z.string() });
/** One record the caller's organisation issued, in full, to view or print again. */
export const IssuedRecordDetailSchema = z.object({ credentialId: z.string(), recordId: z.string().uuid(), recordType: z.enum(['test_report', 'receipt', 'invoice']), status: CredentialStatusValueSchema, statusReason: z.string().optional(), issuedAt: z.string().datetime(), issuerName: z.string(), holderDid: z.string().min(8), claims: z.record(z.string(), z.unknown()), report: z.object({ ref: z.string(), sha256: Hex64Schema, key: z.string() }).optional(), recordQr: z.string(), verifyUrl: z.string() });
/** Public check behind the Record QR on a lab report, receipt or invoice. */
export const RecordVerifyResultSchema = z.object({ outcome: z.enum(['valid', 'withdrawn', 'under_review', 'issuer_licence_inactive', 'invalid']), checks: z.array(CheckSchema), recordType: z.enum(['test_report', 'receipt', 'invoice']).optional(), recordNo: z.string().optional(), issuedAt: z.string().datetime().optional(), statusReason: z.string().optional(), issuer: z.object({ did: z.string().min(8), name: z.string(), licenceNo: z.string().optional(), licenceStatus: LicenceStatusSchema }).optional(), details: z.array(LabelValueSchema).optional(), reportSha256: Hex64Schema.optional() });
export const UpdateOrganisationSchema = z.object({ orgName: z.string().min(2).max(120) });
export const AuditVerifySchema = z.object({ ok: z.boolean(), length: z.number().int(), brokenAtSeq: z.number().int().optional() });

export type Error = z.infer<typeof ErrorSchema>;
export type Money = z.infer<typeof MoneySchema>;
export type Hex64 = z.infer<typeof Hex64Schema>;
export type IsoDate = z.infer<typeof IsoDateSchema>;
export type Role = z.infer<typeof RoleSchema>;
export type LicenceStatus = z.infer<typeof LicenceStatusSchema>;
export type Geo = z.infer<typeof GeoSchema>;
export type Check = z.infer<typeof CheckSchema>;
export type LabelValue = z.infer<typeof LabelValueSchema>;
export type Health = z.infer<typeof HealthSchema>;
export type RegisterPatient = z.infer<typeof RegisterPatientSchema>;
export type Login = z.infer<typeof LoginSchema>;
export type User = z.infer<typeof UserSchema>;
export type AuthResult = z.infer<typeof AuthResultSchema>;
export type CreateLicence = z.infer<typeof CreateLicenceSchema>;
export type Licence = z.infer<typeof LicenceSchema>;
export type LicenceCheck = z.infer<typeof LicenceCheckSchema>;
export type Revoke = z.infer<typeof RevokeSchema>;
export type Suspend = z.infer<typeof SuspendSchema>;
export type Reinstate = z.infer<typeof ReinstateSchema>;
export type CredentialStatus = z.infer<typeof CredentialStatusSchema>;
export type OrderDraft = z.infer<typeof OrderDraftSchema>;
export type OrderDraftResult = z.infer<typeof OrderDraftResultSchema>;
export type IssueOrder = z.infer<typeof IssueOrderSchema>;
export type IssueOrderResult = z.infer<typeof IssueOrderResultSchema>;
export type DoctorAuthorisation = z.infer<typeof DoctorAuthorisationSchema>;
export type OrderSummary = z.infer<typeof OrderSummarySchema>;
export type OrderVerifyResult = z.infer<typeof OrderVerifyResultSchema>;
export type VaultCredential = z.infer<typeof VaultCredentialSchema>;
export type VaultInboxItem = z.infer<typeof VaultInboxItemSchema>;
export type VaultAck = z.infer<typeof VaultAckSchema>;
export type VaultAlert = z.infer<typeof VaultAlertSchema>;
export type CreatePresentationRequest = z.infer<typeof CreatePresentationRequestSchema>;
export type RequestStatus = z.infer<typeof RequestStatusSchema>;
export type VerificationResult = z.infer<typeof VerificationResultSchema>;
export type PresentationRequest = z.infer<typeof PresentationRequestSchema>;
export type RespondPresentation = z.infer<typeof RespondPresentationSchema>;
export type RespondPresentationResult = z.infer<typeof RespondPresentationResultSchema>;
export type LineItem = z.infer<typeof LineItemSchema>;
export type Dispense = z.infer<typeof DispenseSchema>;
export type DispenseResult = z.infer<typeof DispenseResultSchema>;
export type CreateTestReport = z.infer<typeof CreateTestReportSchema>;
export type TestReportResult = z.infer<typeof TestReportResultSchema>;
export type BatchStatus = z.infer<typeof BatchStatusSchema>;
export type BatchInfo = z.infer<typeof BatchInfoSchema>;
export type CreateBatch = z.infer<typeof CreateBatchSchema>;
export type CreateBatchResult = z.infer<typeof CreateBatchResultSchema>;
export type DispatchBatch = z.infer<typeof DispatchBatchSchema>;
export type DispatchResult = z.infer<typeof DispatchResultSchema>;
export type BatchHistoryEvent = z.infer<typeof BatchHistoryEventSchema>;
export type StockItem = z.infer<typeof StockItemSchema>;
export type PackVerify = z.infer<typeof PackVerifySchema>;
export type PackVerifyResult = z.infer<typeof PackVerifyResultSchema>;
export type StockReturn = z.infer<typeof StockReturnSchema>;
export type ReturnListItem = z.infer<typeof ReturnListItemSchema>;
export type RevocationEntry = z.infer<typeof RevocationEntrySchema>;
export type CreateRecall = z.infer<typeof CreateRecallSchema>;
export type Recall = z.infer<typeof RecallSchema>;
export type DoctorProfile = z.infer<typeof DoctorProfileSchema>;
export type StartDoctorCheck = z.infer<typeof StartDoctorCheckSchema>;
export type PendingDoctorCheck = z.infer<typeof PendingDoctorCheckSchema>;
export type DoctorCheck = z.infer<typeof DoctorCheckSchema>;
export type RespondDoctorCheck = z.infer<typeof RespondDoctorCheckSchema>;
export type Report = z.infer<typeof ReportSchema>;
export type Alert = z.infer<typeof AlertSchema>;
export type StoredFile = z.infer<typeof StoredFileSchema>;
export type IssuedRecord = z.infer<typeof IssuedRecordSchema>;
export type InvoiceParty = z.infer<typeof InvoicePartySchema>;
export type InvoiceLine = z.infer<typeof InvoiceLineSchema>;
export type Invoice = z.infer<typeof InvoiceSchema>;
export type PrescriptionPrint = z.infer<typeof PrescriptionPrintSchema>;
export type IssuedRecordDetail = z.infer<typeof IssuedRecordDetailSchema>;
export type RecordVerifyResult = z.infer<typeof RecordVerifyResultSchema>;
export type UpdateOrganisation = z.infer<typeof UpdateOrganisationSchema>;
export type AuditVerify = z.infer<typeof AuditVerifySchema>;
