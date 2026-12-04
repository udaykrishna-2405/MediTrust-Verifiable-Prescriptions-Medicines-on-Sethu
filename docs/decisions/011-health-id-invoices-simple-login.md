# 011 · Health ID (T0), manufacturer invoices, B2B licence checks, simple login, files in Postgres

**Status:** Accepted (contract v1.0.0). Amends 010.

## Context

The team architecture image adds things v0.5 did not have: the government gives every patient an
ABHA-like health ID card; the pharmacy and the manufacturer check each other's licences before stock
moves (checks 5 and 6); both the pharmacy and the manufacturer issue bills; the patient can check a
lab's licence (check 10). The Sethu Team Guide also says teams keep their own users — Sethu does not
manage app logins — and the sandbox offers no file storage.

## Decision

1. **T0 health ID** · `sudophish-healthid-v1`, issued by the demo regulator's DID to the patient's DID
   at sign-up (`DEMO-HID-xxxx-xxxx`). Claims: health_id, holder_name, year_of_birth, age_band, gender,
   blood_group, emergency_contact, register_source. New purpose `patient-identity`: a doctor scans the
   patient's **My ID QR**, the vault approves, and only age band, year of birth, gender and blood group
   are disclosed (emergency contact is forbidden). **An order draft needs a verified identity request
   for the same patient** (`identityRequestId`, else `HEALTH_ID_REQUIRED`); the order carries `health_id`.
2. **Invoices are records.** `record_type` gains `invoice`. A dispatch issues, from the manufacturer's
   DID to the pharmacy: the batch credential (T4) and a GST invoice (T3, `buyer_name`, `dispatch_id`,
   `total_amount`, `gst_amount`). The pharmacy's receipt to the patient is the other bill.
3. **B2B licence checks are enforced, not just displayed.** Dispatch refuses an unlicensed pharmacy
   (check 6, `NOT_LICENSED`); stock re-reads the maker's licence live on every load and dispensing is
   blocked from a maker whose licence is not active (check 5, `MAKER_NOT_LICENSED`). Pharmacies, labs
   and manufacturers show a **Trusted by MediTrust** counter QR (`org` kind, `/t/` URL) that anyone can
   scan (check 10).
4. **Simple login, our own users.** Email + password (scrypt, emails stored as a peppered hash), then
   a passkey. Every role may "Skip for now" and add one later from the Profile page in every app;
   doctors must have one before signing an order or answering a live check (`PASSKEY_SETUP_REQUIRED`). Sessions are
   random tokens stored as sha256. OTP and phone login are dropped. Patients can self-register; staff
   accounts are seeded or created by the regulator's licensing flow.
5. **Files in Postgres, encrypted.** Lab PDFs and register photos are AES-256-GCM encrypted
   (`iv ‖ ciphertext ‖ tag`) with a per-file key. The credential carries `report_ref` + `report_sha256`;
   the vault decrypts in the browser with WebCrypto after checking the hash. IPFS is dropped.
6. **Five schemas, still five issuer slots.** Regulator (T0, T1), Dr_A (T2), Apex lab (T3),
   Pharmacy_X (T3), PharmaCo (T3 invoices, T4).

## Consequences

- Contract v1.0.0: 54 operations; new auth, `checkLicence`, `listHeldCredentials`, `getFile`,
  `listBatches`, `listIssuedRecords`.
- The demo has one more step (scan the patient's ID before writing), which is exactly the
  "is this really the patient" check the image asks for.
- Postgres holds ciphertext of health files; `SERVER_SECRET` must be strong in production.
