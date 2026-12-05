#!/usr/bin/env python3
"""Single source of truth for the backend API (contract owner: P1).

Builds contracts/openapi.yaml AND packages/shared/src/api.ts from the definitions below, so the
contract and its zod mirror cannot drift. Then `npm run gen:client` builds the typed client.

    npm run build:contract     # = python3 scripts/build-contract.py && npm run gen:client
    npm run check:contract     # CI: fails if the generated files are out of date
"""
import json, re, sys, os
ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
VERSION = "1.0.0"

# ---------------- schema DSL ----------------
def R(n): return {"$ref": f"#/components/schemas/{n}"}
def S(**k): return {"type": "string", **k}
def I(**k): return {"type": "integer", **k}
def N(**k): return {"type": "number", **k}
B = {"type": "boolean"}
def A(items, **k): return {"type": "array", "items": items, **k}
def E(*vals, **k): return {"type": "string", "enum": list(vals), **k}
DT = S(format="date-time")
UUID = S(format="uuid")
DID = S(minLength=8)
ANYMAP = {"type": "object", "additionalProperties": True}
def O(props, req=None, desc=None):
    """props: name -> schema; a name ending in '?' is optional."""
    p, r = {}, []
    for k, v in props.items():
        if k.endswith("?"): p[k[:-1]] = v
        else: p[k] = v; r.append(k)
    o = {"type": "object"}
    if desc: o["description"] = desc
    if r: o["required"] = r
    o["properties"] = p
    return o

C = {}  # ordered components
def comp(name, schema, doc=None):
    C[name] = (schema, doc)

comp("Error", O({"error": O({"code": S(examples=["ORDER_USED_UP"]), "message": S()})}))
comp("Money", S(pattern=r"^\d+\.\d{2}$", examples=["62.00"]))
comp("Hex64", S(pattern="^[0-9a-f]{64}$"))
comp("IsoDate", S(format="date"))
comp("Role", E("patient", "doctor", "lab", "pharmacist", "regulator", "manufacturer"))
comp("Purpose", E("patient-identity", "dispense", "run-test", "report-to-doctor", "claim-insurer", "claim-employer", "doctor-licence"))
comp("AgeBand", E("0-5", "6-12", "13-17", "18-59", "60+"))
comp("DrugForm", E("tablet", "capsule", "syrup", "injection", "drops", "ointment", "inhaler", "other"))
comp("DrugSchedule", E("OTC", "H", "H1", "X"))
comp("LicenceType", E("doctor", "lab", "pharmacy", "manufacturer"))
comp("OrderType", E("medicine", "test"))
comp("CredentialStatusValue", E("active", "suspended", "revoked", "expired", description="Live status from Sethu GET /v1/credentials/{id}/status"))
comp("LicenceStatus", E("active", "suspended", "revoked", "expired", "unknown"))
comp("Geo", O({"lat": N(), "lng": N()}))
comp("Check", O({"name": S(examples=["signature", "issuer_approved", "revocation_status", "suspension_status", "holder_binding", "nonce", "audience", "doctor_approval", "doctor_licence_active", "verifier_licensed", "fills_left"]),
                 "ok": B, "detail?": S()}),
     "One line of a verification checklist. Sethu's own checks keep their Sethu names.")
comp("LabelValue", O({"label": S(), "value": S()}))

comp("Health", O({"status": S(const="ok"), "sethuMode": E("live", "mock"), "version": S()}))
comp("Gender", E("female", "male", "other", "undisclosed"))
comp("BloodGroup", E("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "unknown"))
comp("RegisterPatient", O({"email": S(format="email"), "password": S(minLength=8, maxLength=128), "displayName": S(minLength=1, maxLength=80),
    "yearOfBirth": I(minimum=1900, maximum=2100), "gender?": R("Gender"), "bloodGroup?": R("BloodGroup"), "emergencyContact?": S(maxLength=120)}),
    "Patient sign-up. Creates the patient's Sethu DID and the government issues a health ID card (T0) to it.")
comp("Login", O({"email": S(format="email"), "password": S(minLength=1, maxLength=128)}))
comp("User", O({"id": S(), "role": R("Role"), "displayName": S(), "did?": DID, "orgName?": S()}),
     "Every staff member acts through their own DID (doctor) or their organisation's DID (lab, pharmacy, manufacturer, regulator).")
comp("AuthResult", O({"user": R("User"), "token": dict(S(), description="Session token (Authorization: Bearer)")}),
    "Signed in: email + password, one step, every role.")

# ---- T1 licences
comp("CreateLicence", O({
    "holderDid": dict(DID, description="The licensee's own DID (doctor) or organisation DID"),
    "licenceType": R("LicenceType"), "holderName": S(), "licenceNo": S(), "authority": S(examples=["Tamil Nadu Medical Council"]),
    "qualification?": S(), "specialty?": S(), "address?": S(), "gstin?": S(pattern="^[0-9A-Z]{15}$"),
    "photoBase64?": S(maxLength=200000), "validUntil": R("IsoDate")}),
    "T1. Regulator issues a sudophish-licence-v1 credential. Doctors need qualification; labs, pharmacies and manufacturers need address and gstin.")
comp("Licence", O({"credentialId": S(), "holderDid": DID, "licenceType": R("LicenceType"), "holderName": S(),
    "licenceNo": S(), "authority": S(), "status": R("CredentialStatusValue"), "statusReason?": S(),
    "validUntil": R("IsoDate"), "registerSource": S(examples=["TN-HEALTH-REGISTER"])}))
comp("LicenceCheck", O({"did": DID, "found": B, "licenceType?": R("LicenceType"), "holderName?": S(), "licenceNo?": S(), "authority?": S(),
    "status": R("LicenceStatus"), "registerSource?": S(), "validUntil?": R("IsoDate"), "checkedAt": DT}),
    "Live licence status of any DID — behind the Trusted-by-MediTrust counter QR, and used by pharmacies to check makers and makers to check pharmacies.")
comp("Revoke", O({"reasonCode": S(), "reasonText": S(minLength=3, maxLength=500)}),
     "Permanent. reasonCode must be in the schema's revokeReasons (schemas/registry.json).")
comp("Suspend", O({"reasonCode": S(), "reasonText": S(minLength=3, maxLength=500)}),
     "Reversible. reasonCode must be in the schema's suspendReasons (schemas/registry.json).")
comp("Reinstate", O({"note?": S(maxLength=500)}))
comp("CredentialStatus", O({"credentialId": S(), "schemaId": S(), "status": R("CredentialStatusValue"),
    "changedAt?": DT, "reasonCode?": S(), "reasonText?": S()}))

# ---- T2 doctor orders
comp("OrderDraft", O({
    "patientDid": DID, "identityRequestId": dict(UUID, description="The verified patient-identity request for this patient (T0 health ID checked)"), "orderType": R("OrderType"),
    "patient": O({"name": S(minLength=1), "ageBand": R("AgeBand"), "weightKg?": N(exclusiveMinimum=0, maximum=300)}),
    "diagnosis?": S(),
    "medicine?": O({"generic": S(minLength=1), "strength": S(minLength=1), "form": R("DrugForm"), "dosage": S(minLength=1),
                    "quantityTotal": I(minimum=1), "maxPerFill": I(minimum=1), "schedule": R("DrugSchedule")}),
    "test?": O({"tests": A(S(), minItems=1), "notes?": S()}),
    "validDays?": I(minimum=1, maximum=90)}),
    "Step 1. The doctor must first verify the patient's health ID (purpose patient-identity). medicine is required when orderType = medicine, test when orderType = test.")
comp("OrderDraftResult", O({"draftId": UUID, "contentHash": R("Hex64"), "contentHashShort": S(minLength=8, maxLength=8),
    "issuedAt": DT, "issuerDid": dict(DID, description="The doctor's own DID — it issues the credential"),
    "summary": A(R("LabelValue")),
    "expiresAt": DT}))
comp("IssueOrder", O({"draftId": UUID, "confirmContentHash": dict(R("Hex64"), description="The content hash the doctor reviewed; must match the draft")}),
     "Step 2. The signed-in doctor confirms the reviewed content hash; the backend seals the approval, re-checks the licence on Sethu, then issues from the doctor's DID.")
comp("IssueOrderResult", O({"orderId": UUID, "credentialId": S(), "orderType": R("OrderType"), "contentHash": R("Hex64"),
    "doctorAuthzId": S(), "orderQr": S(description="mt:ord: string — the unique Order Verification QR"),
    "verifyUrl": S(format="uri", description="verify-web /o/<payload> URL printed under the QR")}))
comp("DoctorAuthorisation", O({"id": S(), "contentHash": R("Hex64"), "doctorDid": DID, "authorisedAt": DT,
    "method": E("signed_in_confirmation"), "seal": dict(R("Hex64"), description="HMAC-SHA256 under the server secret over id|doctorDid|contentHash|authorisedAt"),
    "sealValid": B,
    "licenceCredentialId": S(), "licenceStatusAtIssue": R("LicenceStatus")}))
comp("OrderSummary", O({"orderId": UUID, "orderType": R("OrderType"), "title": S(description="Drug generic or the list of tests"),
    "quantityTotal?": I(), "quantityLeft?": I(),
    "status": E("issued", "partly_filled", "used_up", "expired", "cancelled"), "createdAt": DT}))
comp("OrderVerifyResult", O({
    "outcome": E("valid", "used_up", "expired", "cancelled", "doctor_licence_inactive", "authorisation_invalid", "invalid"),
    "checks": A(R("Check")), "orderType?": R("OrderType"),
    "doctor?": O({"did": DID, "name": S(), "regNo": S(), "authority": S(), "licenceStatus": R("LicenceStatus"), "registerSource": S()}),
    "authorisation?": O({"authorisedAt": DT, "contentHashShort": S(), "approvalVerified": B}),
    "fill?": O({"status": E("not_filled", "partly_filled", "used_up"), "fills": I(), "lastFilledAt?": DT}),
    "validUntil?": R("IsoDate")}),
    "What anyone scanning the Order QR sees. Never the drug, tests, diagnosis or patient.")

# ---- vault
comp("VaultCredential", O({"credentialId": S(), "schemaId": S(examples=["sudophish-order-v1"]), "credentialType": S(),
    "issuerDid": DID, "issuerName": S(), "credential": S(description="Raw SD-JWT or VC-JWT from Sethu"),
    "claims": ANYMAP, "receivedAt": DT, "validUntil?": R("IsoDate"), "status?": R("CredentialStatusValue"),
    "report?": O({"ref": S(), "sha256": R("Hex64"), "key": S(description="base64url AES-256-GCM key")}),
    "orderQr?": dict(S(), description="Doctor orders: the mt:ord: Order QR the patient shows at the counter"),
    "orderState?": dict(S(), description="Doctor orders: issued | partly_filled | used_up | cancelled | expired (a used-up order is also revoked on Sethu)"),
    "verifyUrl?": dict(S(), description="Doctor orders: verify-web /o/ link; records (lab report, receipt, invoice): verify-web /r/ link")}))
comp("VaultInboxItem", O({"requestId": UUID, "purpose": R("Purpose"), "verifierName": S(), "credentialId?": S(), "expiresAt": DT}))
comp("VaultAck", O({"credentialIds": A(S())}))
comp("VaultAlert", O({"alertId": S(), "kind": E("recall", "quality_hold", "order_cancelled", "doctor_licence_changed"),
    "title": S(), "detail": S(), "credentialId?": S(), "batchNo?": S(), "createdAt": DT}),
    "Recall alerts come from matching batch_nos on the patient's receipts (T3) against revoked or held batches (T4).")

# ---- presentations
comp("CreatePresentationRequest", O({"purpose": R("Purpose"),
    "orderToken?": S(description="Token from a scanned Order QR; routes the request to that patient's vault inbox"),
    "patientDid?": dict(DID, description="From a scanned patient ID QR (patient-identity); routes the request to that patient's inbox"),
    "recordToken?": S(description="report-to-doctor: token from the Record QR on a printed lab report; asks that report's patient for it")}))
comp("RequestStatus", E("pending", "responded", "verified", "failed", "expired"))
comp("VerificationResult", O({"pass": B, "checks": A(R("Check")), "disclosed": ANYMAP, "schemaId": S(), "credentialId": S(),
    "issuer": O({"did": DID, "name": S(), "licenceStatus": R("LicenceStatus")}),
    "order?": O({"orderId": UUID, "orderType": R("OrderType"), "quantityTotal?": I(), "quantityLeft?": I(), "maxPerFill?": I(),
                 "doctorAuthorisationValid": B, "doctorLicenceStatus": R("LicenceStatus"),
                 "prescriberReviewRequired": dict(B, description="Doctor licence inactive since issue: H1/X blocked, others need pharmacist review")}),
    "identity?": O({"patientDid": DID, "healthId": S(), "holderName": S()}),
    "report?": O({"ref": S(), "sha256": R("Hex64"), "key": S(description="base64url AES-256-GCM key")}, desc="report-to-doctor: the lab report PDF the patient shared, for the doctor to open"),
    "errorCode?": S()}))
comp("PresentationRequest", O({"requestId": UUID, "purpose": R("Purpose"), "audience": dict(DID, description="Verifier DID used as presentation audience"),
    "nonce": S(), "requestedClaims": A(S()), "acceptedSchemas": A(S()),
    "verifier": O({"name": S(), "did": DID, "role": S(),
                   "licence": O({"type": E("doctor", "lab", "pharmacy", "manufacturer", "none"), "status": E("active", "suspended", "revoked", "expired", "unknown", "none")})}),
    "status": R("RequestStatus"), "expiresAt": DT, "qr?": S(description="mt:req: string, create response only"),
    "order?": O({"orderType": R("OrderType"), "state": S(description="issued | partly_filled | used_up | cancelled | expired"), "title": S(),
                 "quantityTotal?": I(), "quantityLeft?": I(), "doctorName?": S()}, desc="For a scanned Order QR: the order's current state, so both sides see why it can or cannot be used"),
    "result?": R("VerificationResult")}))
comp("RespondPresentation", O({"credentialId": S(), "disclose": A(S())}))
comp("RespondPresentationResult", O({"status": R("RequestStatus"), "errorCode?": S()}))

# ---- dispensing (T2 → T3 receipt) and lab
comp("LineItem", O({"name": S(), "qty": I(minimum=1), "unitPrice": R("Money"), "batchNo": S(), "serials?": A(S())}))
comp("Dispense", O({"requestId": UUID, "quantity": I(minimum=1), "lineItems": A(R("LineItem"), minItems=1),
    "pharmacistReviewedPrescriber?": dict(B, description="Must be true when result.order.prescriberReviewRequired")}),
    "Pharmacist dispenses against a verified request. Every batchNo must be a batch this pharmacy holds a credential for.")
comp("DispenseResult", O({"dispenseId": S(), "quantityLeft": I(), "orderRevoked": B,
    "receiptCredentialId": dict(S(), description="T3 receipt issued to the patient (carries batch_nos)"), "batchNos": A(S())}))
comp("CreateTestReport", O({"requestId": UUID, "tests": A(S(), minItems=1), "resultSummary": S(minLength=1, maxLength=1000),
    "reportBase64?": dict(S(maxLength=2000000), description="Full report PDF; encrypted and stored off-chain, key goes to the vault"),
    "totalAmount?": R("Money"), "gstAmount?": R("Money")}),
    "Lab finishes a test order: issues a T3 test_report to the patient and revokes the order (used_up).")
comp("TestReportResult", O({"recordId": UUID, "credentialId": S(), "orderRevoked": B, "reportRef?": S()}))

# ---- T4 batches
comp("BatchStatus", E("active", "on_hold", "recalled"))
comp("BatchInfo", O({"batchNo": S(examples=["PX22"]), "assetId": S(examples=["sudophish-batch-PX22"]), "brand": S(), "generic": S(),
    "strength?": S(), "formulationVersion": S(), "manufacturerName": S(), "mfgDate": R("IsoDate"), "expiryDate": R("IsoDate"),
    "packCount": I(), "status": R("BatchStatus")}))
comp("CreateBatch", O({"brand": S(), "generic": S(), "strength?": S(), "formulationVersion": S(), "batchNo": S(pattern="^[A-Z0-9]{2,12}$"),
    "mfgDate": R("IsoDate"), "expiryDate": R("IsoDate"), "mfgLicenceNo": S(), "packCount": I(minimum=1, maximum=2000)}),
    "Manufacturer creates a batch: pack serials, Merkle root, and a Sethu asset owned by the manufacturer.")
comp("CreateBatchResult", O({"batch": R("BatchInfo"), "merkleRoot": R("Hex64"),
    "metadataHash": S(pattern="^0x[0-9a-f]{64}$", description="Sethu asset metadata_hash = 0x + sha256(canonical batch metadata incl. merkleRoot)"),
    "packs": A(O({"serial": S(examples=["PX22-000001"]), "qr": S(), "url": S(format="uri")}))}))
comp("DispatchBatch", O({"pharmacyDid": DID, "quantity": I(minimum=1), "unitPrice": R("Money")}),
     "Backend checks the pharmacy's licence (T1), transfers the Sethu asset to the pharmacy, issues the batch credential and an invoice (T3) to it.")
comp("DispatchResult", O({"dispatchId": S(), "credentialId": S(), "invoiceCredentialId": S(), "pharmacyName": S(), "assetOwnerDid": DID}))
comp("BatchHistoryEvent", O({"event": E("created", "transferred", "on_hold", "released", "recalled"), "at": DT,
    "fromDid?": DID, "toDid?": DID, "toName?": S(), "note?": S()}))
comp("StockItem", O({"batchNo": S(), "brand": S(), "generic": S(), "credentialId": S(), "receivedQuantity": I(),
    "status": R("BatchStatus"), "expiryDate": R("IsoDate"), "receivedAt": DT,
    "maker": O({"did": DID, "name": S(), "licenceStatus": R("LicenceStatus")}),
    "invoice?": O({"credentialId": S(), "totalAmount": R("Money"), "status": R("CredentialStatusValue"), "changedAt?": DT, "reason?": dict(S(), description="Why the maker withdrew or held the invoice")})}),
    "Received stock. The maker's licence is re-checked live on every read (triangle: pharmacy verifies manufacturer).")
comp("PackVerify", O({"qr": S(description="mt:pack: string or verify-web /p/ URL"), "context": E("public", "dispense"), "geo?": R("Geo")}))
comp("PackVerifyResult", O({"result": E("genuine", "recalled", "on_hold", "expired", "already_dispensed", "suspected_clone", "invalid"),
    "serial?": S(), "batch?": R("BatchInfo"),
    "sale?": O({"pharmacyName": S(), "soldAt": DT}),
    "revocation?": O({"reasonCode": S(examples=["formulation_discontinued"]), "reasonText": S(), "at": DT})}))
comp("StockReturn", O({"batchNo": S(), "quantity": I(minimum=1), "reasonCode": E("quality_recall", "formulation_discontinued", "expired")}))
comp("ReturnListItem", O({"batchNo": S(), "brand": S(), "reasonCode": S(), "reasonText": S(), "quantityHeld": I()}))

# ---- revocations, recalls
comp("RevocationEntry", O({"credentialId": S(), "schemaId": S(), "issuerDid": DID, "issuerName": S(),
    "action": E("revoked", "suspended", "reinstated"), "reasonCode": S(),
    "reasonText?": S(description="Public entries, or regulator and affected party only"),
    "visibility": E("public", "restricted"), "at": DT}))
comp("CreateRecall", O({"batchNo": S(), "action": E("recall", "hold", "release"),
    "reasonCode": S(description="recall: quality_recall | formulation_discontinued; hold: quality_hold"),
    "reasonText": S(minLength=3, maxLength=500), "severity": E("low", "high", "critical")}),
    "recall = revoke every batch credential (permanent); hold = suspend; release = reinstate.")
comp("Recall", O({"batchNo": S(), "brand": S(), "action": E("recall", "hold", "release"), "reasonCode": S(), "reasonText": S(),
    "severity": E("low", "high", "critical"), "at": DT, "pharmaciesNotified": I(), "patientsNotified": I()}))

# ---- doctors (T1 in person)
comp("DoctorProfile", O({"doctorDid": DID,
    "licence": O({"status": R("LicenceStatus"), "holderName": S(), "licenceNo": S(), "authority": S(), "qualification?": S(),
                  "specialty?": S(), "photoDataUrl?": S(), "registerSource": S(), "validUntil": R("IsoDate")}),
    "statusSource": E("sethu", "mock"), "checkedAt": DT}),
    "Behind the permanent Doctor Identity QR. Proves the licence exists and is live, not that the person holding the QR is the doctor — compare the photo or run a live check.")
comp("StartDoctorCheck", O({"doctorDid": DID}))
comp("PendingDoctorCheck", O({"checkId": UUID, "matchCode": S(minLength=4, maxLength=4), "createdAt": DT, "expiresAt": DT}))
comp("DoctorCheck", O({"checkId": UUID, "status": E("pending", "verified", "failed", "declined", "expired"),
    "matchCode": S(minLength=4, maxLength=4, description="Short code both screens show"),
    "doctor?": O({"did": DID, "name": S(), "photoDataUrl?": S(), "licenceNo": S(), "authority": S(), "qualification?": S(),
                  "specialty?": S(), "licenceStatus": R("LicenceStatus"), "registerSource": S()})}))
comp("RespondDoctorCheck", O({"allow": B}))

# ---- regulator
comp("Report", O({"kind": E("doctor", "pack", "pharmacy", "lab"), "ref": S(), "note?": S(maxLength=500),
    "evidence?": S(maxLength=100000, description="JSON evidence pack (receipt credential id, presentation) when reporting a pharmacy or lab"),
    "geo?": R("Geo")}))
comp("Alert", O({"id": S(), "kind": E("clone", "doctor_report", "pack_report", "pharmacy_report", "lab_report", "licence_suspended", "licence_revoked", "licence_reinstated", "volume"),
    "ref": S(), "detail": S(), "createdAt": DT, "geo?": R("Geo")}))
comp("StoredFile", O({"ref": S(), "sha256": R("Hex64"), "mediaType": S(), "ciphertextBase64": S(description="iv (12 bytes) || ciphertext || tag, base64")}))
comp("IssuedRecord", O({"credentialId": S(), "recordId": UUID, "recordType": E("test_report", "receipt", "invoice"), "status": R("CredentialStatusValue"),
    "batchNos": A(S()), "totalAmount?": R("Money"), "createdAt": DT}))
comp("InvoiceParty", O({"name": S(), "did": DID, "licenceNo?": S(), "gstin?": S(), "address?": S()}))
comp("InvoiceLine", O({"description": S(), "batchNo": S(), "expiryDate": R("IsoDate"), "quantity": I(minimum=1), "unitPrice": R("Money"), "amount": R("Money")}))
comp("Invoice", O({"credentialId": S(), "invoiceNo": S(description="Short printable number derived from the record id"), "dispatchId": S(), "issuedAt": DT,
    "status": R("CredentialStatusValue"), "statusReason?": S(), "seller": R("InvoiceParty"), "buyer": R("InvoiceParty"), "lines": A(R("InvoiceLine")),
    "subtotal": R("Money"), "gstRatePercent": dict(S(), examples=["5"]), "gstAmount": R("Money"), "total": R("Money"),
    "recordQr": S(description="mt:rec: Record Verification QR"), "verifyUrl": S(description="verify-web /r/ link")}),
    "A manufacturer's GST invoice to a pharmacy (T3 record_type = invoice), ready to print.")
comp("PrescriptionPrint", O({"orderId": UUID, "credentialId": S(), "orderType": R("OrderType"), "issuedAt": DT, "validUntil": R("IsoDate"),
    "status": S(description="issued | partly_filled | used_up | expired | cancelled"), "contentHashShort": S(minLength=8, maxLength=8),
    "doctor": O({"name": S(), "regNo": S(), "did": DID, "hospital?": S(), "qualification?": S(), "specialty?": S(), "authority?": S(), "address?": S()}),
    "patient": O({"name": S(), "ageBand": R("AgeBand"), "healthId?": S(), "weightKg?": N(description="kg")}),
    "diagnosis?": S(), "medicine?": O({"generic": S(), "strength?": S(), "form?": S(), "dosage?": S(), "quantityTotal?": I(), "maxPerFill?": I(), "schedule?": S()}),
    "tests?": A(S()), "testNotes?": S(), "given?": O({"fills": I(), "quantityLeft?": I()}),
    "orderQr": S(description="mt:ord: string"), "verifyUrl": S()}),
    "A prescription or test order laid out for printing, with its Order QR. For the issuing doctor and the patient.")
comp("IssuedRecordDetail", O({"credentialId": S(), "recordId": UUID, "recordType": E("test_report", "receipt", "invoice"), "status": R("CredentialStatusValue"),
    "statusReason?": S(), "issuedAt": DT, "issuerName": S(), "holderDid": DID, "claims": dict(ANYMAP, description="The record's claims as issued (salts removed)"),
    "report?": O({"ref": S(), "sha256": R("Hex64"), "key": S(description="base64url AES-256-GCM key")}),
    "recordQr": S(description="mt:rec: Record Verification QR"), "verifyUrl": S(description="verify-web /r/ link")}),
    "One record the caller's organisation issued, in full, to view or print again.")
comp("RecordVerifyResult", O({
    "outcome": E("valid", "withdrawn", "under_review", "issuer_licence_inactive", "invalid"), "checks": A(R("Check")),
    "recordType?": E("test_report", "receipt", "invoice"), "recordNo?": S(), "issuedAt?": DT, "statusReason?": S(),
    "issuer?": O({"did": DID, "name": S(), "licenceNo?": S(), "licenceStatus": R("LicenceStatus")}),
    "details?": A(R("LabelValue"), description="What the printed page says, to compare against it"),
    "reportSha256?": R("Hex64")}),
    "Public check behind the Record QR on a lab report, receipt or invoice.")
comp("UpdateOrganisation", O({"orgName": S(minLength=2, maxLength=120)}))
comp("AuditVerify", O({"ok": B, "length": I(), "brokenAtSeq?": I()}))

# ---------------- paths ----------------
P = []  # (path, method, opId, tag, summary, opts)
def op(method, path, opId, tag, summary, public=False, optional=False, params=(), body=None, ok="200", resp=None, errs=(), query=(), desc=None):
    P.append(dict(method=method, path=path, opId=opId, tag=tag, summary=summary, public=public, optional=optional, params=params, body=body,
                  ok=ok, resp=resp, errs=errs, query=query, desc=desc))
def arr(n): return {"type": "array", "items": R(n)}
ID = lambda n, fmt=None: (n, fmt)

op("get", "/api/health", "getHealth", "system", "Liveness and Sethu mode", public=True, resp="Health")
op("post", "/api/auth/register", "registerPatient", "auth", "Patient sign-up — creates a DID and a health ID card", public=True, body="RegisterPatient", ok="201", resp="AuthResult", errs=("400", "409"))
op("post", "/api/auth/login", "login", "auth", "Sign in with email and password (every role)", public=True, body="Login", resp="AuthResult", errs=("401", "429"))
op("get", "/api/auth/me", "getMe", "auth", "Current user", resp="User", errs=("401",))
op("put", "/api/auth/me/organisation", "updateMyOrganisation", "auth", "A doctor sets the hospital or clinic they practise at (shown on prescriptions)", body="UpdateOrganisation", resp="User", errs=("400", "403"))
op("post", "/api/auth/logout", "logout", "auth", "End this session", ok="204")

op("get", "/api/licences", "listLicences", "licences", "Regulator lists every licence it issued (T1)", query=(("licenceType", None),), resp=arr("Licence"))
op("post", "/api/licences", "issueLicence", "licences", "Regulator issues a licence credential to a doctor, lab, pharmacy or manufacturer DID", body="CreateLicence", ok="201", resp="Licence", errs=("400", "409"))
op("get", "/api/licences/check/{did}", "checkLicence", "licences", "Public live licence status of any DID (counter QR, maker and pharmacy checks)", public=True, params=(ID("did"),), resp="LicenceCheck", errs=("429",))
op("get", "/api/licences/mine", "getMyLicence", "licences", "The caller's own licence (doctor, lab, pharmacy, manufacturer)", resp="Licence", errs=("404",))

op("post", "/api/orders/drafts", "createOrderDraft", "orders", "Step 1 — validate, fix issued_at and salt, return the content hash for the doctor to confirm", body="OrderDraft", ok="201", resp="OrderDraftResult", errs=("400", "403"),
   desc="Doctor only. Fails with LICENCE_INACTIVE if the doctor's licence is not active on Sethu. Drafts expire after 5 minutes.")
op("post", "/api/orders", "issueOrder", "orders", "Step 2 — the doctor confirms the hash, then issue the order credential from the doctor's DID", body="IssueOrder", ok="201", resp="IssueOrderResult", errs=("400", "403", "409"))
op("get", "/api/orders", "listMyOrders", "orders", "Doctor's own orders with fill status", resp=arr("OrderSummary"))
op("get", "/api/orders/{orderId}/print", "getPrescriptionPrint", "orders", "Printable prescription or test order with its Order QR (issuing doctor or the patient)", params=(ID("orderId", "uuid"),), resp="PrescriptionPrint", errs=("403", "404"))
op("post", "/api/orders/{orderId}/cancel", "cancelOrder", "orders", "Doctor cancels an order (revokes it on Sethu, reason cancelled_by_doctor)", params=(ID("orderId", "uuid"),), body="Revoke", ok="204", errs=("403", "404"))
op("get", "/api/doctor-authorisations/{authzId}", "getDoctorAuthorisation", "orders", "Sealed doctor approval for an order (regulator, the doctor, the patient)", params=(ID("authzId"),), resp="DoctorAuthorisation", errs=("403", "404"))
op("get", "/api/record-verify/{token}", "verifyRecordQr", "records", "Public check behind the Record QR — genuine, issuer licensed, not withdrawn, and what the page says", public=True, params=(ID("token"),), resp="RecordVerifyResult", errs=("429",))
op("get", "/api/order-verify/{orderToken}", "verifyOrderQr", "orders", "Public check behind the Order QR — authentic, doctor licensed, fill status; no medical details", public=True, params=(ID("orderToken"),), resp="OrderVerifyResult", errs=("404", "429"))

op("get", "/api/vault/requests", "getVaultRequests", "vault", "Presentation requests waiting for this patient", resp=arr("VaultInboxItem"))
op("get", "/api/vault/credentials", "getVaultCredentials", "vault", "Credentials held by this patient (Sethu GET /v1/credentials?role=held), with live status", resp=arr("VaultCredential"))
op("post", "/api/vault/ack", "ackVaultCredentials", "vault", "Vault confirms it stored credentials locally", body="VaultAck", ok="204")
op("get", "/api/credentials/held", "listHeldCredentials", "vault", "Credentials held by the caller's DID (staff: licence, batch credentials, invoices)", resp=arr("VaultCredential"))
op("get", "/api/files/{ref}", "getFile", "vault", "Encrypted file (lab report, photo); decrypt with the key from the credential", params=(ID("ref"),), resp="StoredFile", errs=("404",))
op("get", "/api/vault/alerts", "getVaultAlerts", "vault", "Recall and status alerts for this patient (receipt batch numbers matched against recalled batches)", resp=arr("VaultAlert"))

op("post", "/api/presentation-requests", "createPresentationRequest", "presentations", "Verifier (pharmacy, lab, doctor) creates a request, optionally from a scanned Order QR", body="CreatePresentationRequest", ok="201", resp="PresentationRequest", errs=("403",))
op("get", "/api/presentation-requests/{requestId}", "getPresentationRequest", "presentations", "Vault reads request details; verifier polls for the result", params=(ID("requestId", "uuid"),), resp="PresentationRequest", errs=("404", "410"))
op("post", "/api/presentation-requests/{requestId}/respond", "respondPresentationRequest", "presentations", "Patient approves; backend creates the presentation and verifies it on Sethu (POST /v1/presentations, /v1/verify)", params=(ID("requestId", "uuid"),), body="RespondPresentation", resp="RespondPresentationResult", errs=("400", "410"))

op("get", "/api/records/issued", "listIssuedRecords", "fulfilment", "Records the caller's organisation issued (reports, receipts, invoices) with live status", resp=arr("IssuedRecord"))
op("get", "/api/records/issued/{credentialId}", "getIssuedRecord", "fulfilment", "One issued record in full — claims, live status and the report file key (issuer only)", params=(ID("credentialId"),), resp="IssuedRecordDetail", errs=("403", "404"))
op("get", "/api/invoices/{credentialId}", "getInvoice", "records", "A printable invoice — the issuing manufacturer or the receiving pharmacy", params=(ID("credentialId"),), resp="Invoice", errs=("403", "404"))
op("post", "/api/dispenses", "createDispense", "fulfilment", "Pharmacy dispenses against a verified order, updates the fill counter, issues a receipt (T3) to the patient", body="Dispense", ok="201", resp="DispenseResult", errs=("409",))
op("post", "/api/test-reports", "createTestReport", "fulfilment", "Lab issues a test report (T3) against a verified test order and closes the order", body="CreateTestReport", ok="201", resp="TestReportResult", errs=("409",))

op("get", "/api/credentials/{credentialId}/status", "getCredentialStatus", "lifecycle", "Live status of any credential (Sethu GET /v1/credentials/{id}/status)", public=True, params=(ID("credentialId"),), resp="CredentialStatus", errs=("404",))
op("post", "/api/credentials/{credentialId}/revoke", "revokeCredential", "lifecycle", "Issuer revokes one of its credentials (permanent)", params=(ID("credentialId"),), body="Revoke", resp="CredentialStatus", errs=("403", "404"))
op("post", "/api/credentials/{credentialId}/suspend", "suspendCredential", "lifecycle", "Issuer suspends one of its credentials (reversible)", params=(ID("credentialId"),), body="Suspend", resp="CredentialStatus", errs=("403", "404"))
op("post", "/api/credentials/{credentialId}/reinstate", "reinstateCredential", "lifecycle", "Issuer reinstates a suspended credential", params=(ID("credentialId"),), body="Reinstate", resp="CredentialStatus", errs=("403", "404", "409"))
op("get", "/api/revocations", "listRevocations", "lifecycle", "Status-change log — public entries for everyone, all entries for the regulator", optional=True, query=(("since", "date-time"), ("schemaId", None)), resp=arr("RevocationEntry"))

op("post", "/api/batches", "createBatch", "batches", "Manufacturer creates a batch, Merkle root, Sethu asset and pack QRs", body="CreateBatch", ok="201", resp="CreateBatchResult", errs=("409",))
op("get", "/api/batches", "listBatches", "batches", "Manufacturer's own batches", resp=arr("BatchInfo"))
op("get", "/api/batches/{batchNo}", "getBatch", "batches", "Public batch info and status", public=True, params=(ID("batchNo"),), resp="BatchInfo", errs=("404",))
op("post", "/api/batches/{batchNo}/dispatch", "dispatchBatch", "batches", "Manufacturer sends stock to a licensed pharmacy — asset transfer plus batch credential", params=(ID("batchNo"),), body="DispatchBatch", ok="201", resp="DispatchResult", errs=("403", "409"))
op("get", "/api/batches/{batchNo}/history", "getBatchHistory", "batches", "Chain of custody from the Sethu asset history", public=True, params=(ID("batchNo"),), resp=arr("BatchHistoryEvent"), errs=("404",))
op("get", "/api/stock", "listStock", "batches", "Pharmacy's received batches (its batch credentials)", resp=arr("StockItem"))
op("post", "/api/packs/verify", "verifyPack", "batches", "Verify a scanned pack (public, or at the counter with the pharmacist's token)", optional=True, body="PackVerify", resp="PackVerifyResult")
op("get", "/api/stock/returns", "listStockToReturn", "batches", "Pharmacy's recalled, discontinued or expired stock to return", resp=arr("ReturnListItem"))
op("post", "/api/stock/return", "returnStock", "batches", "Record stock returned to the manufacturer", body="StockReturn", ok="204")
op("post", "/api/recalls", "createRecall", "batches", "Manufacturer recalls, holds or releases a batch (revoke / suspend / reinstate every batch credential)", body="CreateRecall", ok="201", resp="Recall", errs=("403", "404"))
op("get", "/api/recalls", "listRecalls", "batches", "Recalls and holds, newest first", public=True, resp=arr("Recall"))

op("get", "/api/doctors/{doctorDid}", "getDoctorProfile", "doctors", "Public status behind the permanent Doctor Identity QR", public=True, params=(ID("doctorDid"),), resp="DoctorProfile", errs=("404", "429"))
op("post", "/api/doctor-checks", "startDoctorCheck", "doctors", "Confirm in person — asks the doctor's app for a fresh licence presentation", public=True, body="StartDoctorCheck", ok="201", resp="DoctorCheck", errs=("404", "429"))
op("get", "/api/doctor-checks", "listPendingDoctorChecks", "doctors", "Doctor app polls live checks waiting for approval", resp=arr("PendingDoctorCheck"))
op("get", "/api/doctor-checks/{checkId}", "getDoctorCheck", "doctors", "Poll a live doctor check result", public=True, params=(ID("checkId", "uuid"),), resp="DoctorCheck")
op("post", "/api/doctor-checks/{checkId}/respond", "respondDoctorCheck", "doctors", "Signed-in doctor allows after matching the code; backend presents the licence bound to the check nonce", params=(ID("checkId", "uuid"),), body="RespondDoctorCheck", ok="204", errs=("400",))

op("post", "/api/reports", "createReport", "regulator", "Report a fake doctor or pack (public), or a pharmacy or lab with evidence (patient)", optional=True, body="Report", ok="204")
op("get", "/api/regulator/alerts", "listAlerts", "regulator", "Regulator alerts", resp=arr("Alert"))
op("get", "/api/audit/verify", "verifyAuditChain", "regulator", "Verify the audit hash chain", resp="AuditVerify")

TAGS = [("system", None), ("auth", None), ("licences", "T1 — Government licences for doctors, labs, pharmacies, manufacturers"),
        ("orders", "T2 — Doctor orders (prescriptions and test orders) issued from the doctor's DID after checking the patient's health ID (T0)"),
        ("vault", "Patient wallet and held credentials"), ("presentations", "Selective disclosure via Sethu presentations"),
        ("fulfilment", "Pharmacy dispense and lab report; both issue T3 records"),
        ("lifecycle", "Revoke / suspend / reinstate and live status"),
        ("batches", "T4 — Medicine batches, Sethu assets, dispatch, recalls, packs"),
        ("doctors", "Doctor Identity QR and live checks"), ("regulator", None)]

# ---------------- emit YAML ----------------
def y(v):
    return json.dumps(v, ensure_ascii=False)
def emit(o, ind):
    """Render a JSON-able value as block YAML (flow style for scalars/short leaves)."""
    pad = "  " * ind
    out = []
    for k, v in o.items():
        key = k if re.match(r"^[A-Za-z_$][\w$-]*$", k) else y(k)
        if isinstance(v, dict) and v and not (set(v) <= {"$ref"}):
            leaf = all(not isinstance(x, (dict, list)) or (isinstance(x, list) and all(not isinstance(i, (dict, list)) for i in x)) for x in v.values())
            if leaf and k not in ("properties",) and len(y(v)) < 110:
                out.append(f"{pad}{key}: {{ " + ", ".join(f"{kk if re.match(r'^[A-Za-z_$][\w$-]*$', kk) else y(kk)}: {y(vv)}" for kk, vv in v.items()) + " }")
            else:
                out.append(f"{pad}{key}:"); out += emit(v, ind + 1)
        elif isinstance(v, dict):
            out.append(f"{pad}{key}: {{ $ref: {y(v['$ref'])} }}" if v else f"{pad}{key}: {{}}")
        elif isinstance(v, list) and any(isinstance(i, dict) for i in v):
            out.append(f"{pad}{key}:")
            for i in v:
                if isinstance(i, dict) and not i:
                    out.append(pad + "  - {}"); continue
                sub = emit(i, ind + 2)
                sub[0] = pad + "  - " + sub[0].lstrip()
                out += sub
        else:
            out.append(f"{pad}{key}: {y(v)}")
    return out

def schema_ref(r):
    if r is None: return None
    if r == "ANY": return dict(ANYMAP)
    if isinstance(r, str): return R(r)
    return r

paths = {}
for p in P:
    o = {"tags": [p["tag"]], "operationId": p["opId"], "summary": p["summary"]}
    if p["desc"]: o["description"] = p["desc"]
    if p["public"]: o["security"] = []
    if p["optional"]: o["security"] = [{}, {"bearerAuth": []}]
    prm = [{"name": n, "in": "path", "required": True, "schema": S(format=f) if f else S()} for n, f in p["params"]]
    prm += [{"name": n, "in": "query", "required": False, "schema": S(format=f) if f else S()} for n, f in p["query"]]
    if prm: o["parameters"] = prm
    if p["body"]: o["requestBody"] = {"required": True, "content": {"application/json": {"schema": schema_ref(p["body"])}}}
    rs = {}
    if p["ok"] == "204": rs["204"] = {"description": "Done"}
    else: rs[p["ok"]] = {"description": "OK", "content": {"application/json": {"schema": schema_ref(p["resp"])}}}
    for e in p["errs"]: rs[e] = {"$ref": "#/components/responses/Error"}
    o["responses"] = rs
    paths.setdefault(p["path"], {})[p["method"]] = o

lines = [f"""openapi: 3.1.0
info:
  title: MediTrust backend API
  version: {VERSION}
  description: |
    Contract between the MediTrust apps (doctor, lab, vault, pharmacy, verify-web, regulator) and
    services/backend. GENERATED together with packages/shared/src/api.ts — never edit one alone.
    Trust triangles on Sethu (decisions 010, 011): T0 health ID cards, T1 licences, T2 doctor
    orders, T3 results / receipts / invoices, T4 medicine batches. Sign-in: email + password.
    Errors always use the Error schema; codes are in
    packages/shared/src/errors.ts. Status changes are polled (every 1 s, at most 120 s).
    The Sethu API key never reaches an app: only services/backend talks to Sethu.
servers:
  - url: http://localhost:4000
    description: Local backend (SETHU_MOCK=true for offline work)
security:
  - bearerAuth: []
tags:"""]
for t, d in TAGS:
    lines.append(f"  - name: {t}" + (f"\n    description: {y(d)}" if d else ""))
lines.append("\npaths:")
for path, ops in paths.items():
    lines.append(f"  {path}:")
    lines += emit(ops, 2)
    lines.append("")
lines.append("""components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT

  responses:
    Error:
      description: Error
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Error' }

  schemas:""")
for name, (sch, doc) in C.items():
    s = dict(sch)
    if doc and "description" not in s: s = {"description": doc, **s}
    lines.append(f"    {name}:")
    lines += emit(s, 3)
yaml_text = "\n".join(lines).replace("{ $ref: \"#/components/responses/Error\" }", "{ $ref: '#/components/responses/Error' }") + "\n"
open(f"{ROOT}/contracts/openapi.yaml", "w").write(yaml_text)

# ---------------- emit zod ----------------
def js_re(p): return "/" + p.replace("/", r"\/") + "/"
def z(s):
    if "$ref" in s: return s["$ref"].split("/")[-1] + "Schema"
    t = s.get("type")
    if t == "object":
        props = s.get("properties")
        if not props:
            ap = s.get("additionalProperties")
            return "z.record(z.string(), z.unknown())" if ap is True or ap is None else f"z.record(z.string(), {z(ap)})"
        req = set(s.get("required", []))
        inner = ", ".join(f"{k}: {z(v)}{'' if k in req else '.optional()'}" for k, v in props.items())
        return f"z.object({{ {inner} }})"
    if t == "array":
        r = f"z.array({z(s['items'])})"
        if "minItems" in s: r += f".min({s['minItems']})"
        return r
    if t == "boolean": return "z.boolean()"
    if t in ("integer", "number"):
        r = "z.number()" + (".int()" if t == "integer" else "")
        if "minimum" in s: r += f".min({s['minimum']})"
        if s.get("exclusiveMinimum") == 0: r += ".positive()"
        if "maximum" in s: r += f".max({s['maximum']})"
        return r
    if t == "string":
        if "enum" in s: return "z.enum([" + ", ".join(f"'{v}'" for v in s["enum"]) + "])"
        if "const" in s: return f"z.literal('{s['const']}')"
        f = s.get("format")
        r = {"date-time": "z.string().datetime()", "date": r"z.string().regex(/^\d{4}-\d{2}-\d{2}$/)", "uri": "z.string().url()",
             "uuid": "z.string().uuid()", "email": "z.string().email()"}.get(f, "z.string()")
        if "pattern" in s: r += f".regex({js_re(s['pattern'])})"
        if "minLength" in s: r += f".min({s['minLength']})"
        if "maxLength" in s: r += f".max({s['maxLength']})"
        return r
    raise ValueError(s)

ts = [f"""// GENERATED with contracts/openapi.yaml (v{VERSION}) — request / response schemas for the backend API.
// The contract and this file are produced together, so they always match. Do not edit one alone:
// change the definition, regenerate both, then run `npm run gen:client`.
import {{ z }} from 'zod';
"""]
for name, (sch, doc) in C.items():
    if doc: ts.append(f"/** {doc} */")
    ts.append(f"export const {name}Schema = {z(sch)};")
ts.append("")
# These types already come from credentials.ts / disclosure.ts (same values; a test checks Purpose).
SKIP_TYPES = {"AgeBand", "BloodGroup", "Gender", "CredentialStatusValue", "DrugForm", "DrugSchedule", "LicenceType", "OrderType", "Purpose"}
for name, (sch, _) in C.items():
    if name not in SKIP_TYPES:
        ts.append(f"export type {name} = z.infer<typeof {name}Schema>;")
open(f"{ROOT}/packages/shared/src/api.ts", "w").write("\n".join(ts) + "\n")
print(f"{len(P)} operations, {len(C)} schemas")
