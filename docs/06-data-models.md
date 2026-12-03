# 06 · Data models

**Four places hold data: Setu (keys and bits), IPFS (encrypted files), the patient's phone (credentials)
and our Postgres (hashes and counters). This file fixes the exact shapes so modules agree.**

## 1. Credential claims

The authoritative definitions are the JSON Schemas in [`schemas/`](../schemas) and the TypeScript
types in [`packages/shared/src/credentials.ts`](../packages/shared/src/credentials.ts).

Encoding rules (until the sandbox confirms other claim types):

| Kind of value | Encoding | Example |
| --- | --- | --- |
| Date | `YYYY-MM-DD` string | `"2028-03-31"` |
| Integer / decimal | Decimal string | `"10"`, `"14.5"` |
| Money | Rupees with 2 decimals, string | `"248.00"` |
| List of strings | Comma-separated string | `"PX22,SR13"` |
| List of objects | JSON-encoded string | `"[{\"name\":\"Paracetamol 250mg/5ml\",\"qty\":1,\"unit_price\":\"62.00\",\"serials\":[\"PX22-000007\"]}]"` |
| Enum | String from the listed values | `"H1"` |

## 2. Postgres (backend, Tier 3b)

Full DDL: [`services/backend/db/schema.sql`](../services/backend/db/schema.sql). No table stores a
diagnosis, item list, patient name or plaintext phone number.

| Table | Purpose | Key columns |
| --- | --- | --- |
| `users` | Staff accounts (doctor, pharmacist, hospital_admin, insurer, regulator, manufacturer); a doctor must have their own `did` | `id`, `role`, `email`, `password_hash`, `display_name`, `did`, `org_did` |
| `patients` | Patient DIDs after OTP | `id`, `phone_hash`, `did` |
| `webauthn_credentials` | Staff passkeys; doctors' bound to their DID | `user_id`, `credential_id`, `bound_did`, `public_key`, `counter` |
| `vault_outbox` | Credentials waiting for the vault to fetch (deleted on ack, TTL 7 days) | `credential_id`, `patient_did`, `payload_encrypted`, `expires_at` |
| `presentation_requests` | Broker state; `holder_did` set when started from a Prescription QR | `id`, `purpose`, `audience`, `nonce`, `verifier_user_id`, `holder_did`, `status`, `result`, `expires_at` |
| `prescription_drafts` | Step 1 of prescribing, encrypted, 10-minute life | `draft_id`, `prescriber_did`, `hospital_did`, `content_hash`, `payload_encrypted`, `expires_at` |
| `prescriptions` | Refill counter + verify-token index | `rx_id_hash` (PK), `credential_id`, `issuer_did`, `prescriber_did`, `content_hash`, `doctor_authz_id`, `verify_token_hash`, `holder_did`, `drug_generic`, `schedule`, `quantity_total`, `quantity_left`, `max_per_fill`, `status`, `valid_until` |
| `dispenses` | Each dispense (also in audit chain) | `id`, `rx_id_hash`, `pharmacy_did`, `quantity`, `pack_serials`, `receipt_credential_id` |
| `batches` | Batch registry | `batch_no` (PK), `batch_did`, `credential_id`, `merkle_root`, `manifest_cid`, `brand`, `generic`, `expiry_date`, `pack_count`, `status` |
| `pack_sales` | Serial → sale (one row per serial; unique) | `serial` (PK), `batch_no`, `pharmacy_did`, `rx_id_hash`, `sold_at` |
| `pack_scans` | Every public or counter scan, for clone watch | `id`, `serial`, `context`, `result`, `geo_lat`, `geo_lng`, `city`, `scanned_at` |
| `stock_receipts` | Pharmacy purchases (for stock vs sales) | `pharmacy_did`, `batch_no`, `quantity`, `received_at` |
| `recalls` | Recall feed (public) | `batch_no`, `reason_code`, `reason_text`, `severity`, `recalled_at` |
| `licences` | Government pharmacy licences | `credential_id`, `holder_did`, `org_did`, `drug_licence_no`, `status`, `valid_until` |
| `practitioner_licences` | Regulator-issued doctor licences (T7; demo issuer = mock regulator) | `credential_id`, `holder_did`, `reg_no`, `council`, `register_source`, `status`, `valid_until` |
| `affiliations` | Hospital-issued doctor affiliations (T6); signing needs active + `prescribing_rights = yes` | `credential_id`, `holder_did`, `hospital_did`, `licence_credential_id`, `designation`, `prescribing_rights`, `status` |
| `doctor_authorisations` | Doctor's approval of one prescription: passkey assertion + DID proof over `content_hash` | `id`, `prescriber_did`, `hospital_did`, `content_hash`, `webauthn_credential_id`, `signature`, `did_proof`, `authorised_at` |
| `stockists` | Manufacturer-issued stockist authorisations | `credential_id`, `manufacturer_did`, `pharmacy_did`, `product_scope`, `status` |
| `revocations` | Reason log for every revocation (docs/11 §3) | `credential_id`, `schema_id`, `issuer_did`, `reason_code`, `reason_text`, `visibility`, `revoked_at` |
| `banned_formulations` | Regulator's ban list | `generic`, `strength`, `reason_text`, `effective_from` |
| `stock_returns` | Recalled / banned / unauthorised stock returned | `pharmacy_did`, `batch_no`, `quantity`, `reason_code` |
| `bills` | Bill index (no items) | `bill_no`, `credential_id`, `issuer_did`, `issued_at` |
| `doctor_checks` | F6 live checks from the Doctor Identity QR | `check_id`, `doctor_did`, `nonce`, `match_code`, `status`, `result`, `expires_at` |
| `reports` | Reports and regulator review queue | `kind` (doctor, pack, pharmacy), `reporter_role`, `evidence`, `evidence_valid`, `status` |
| `alerts` | Regulator and hospital alerts | `kind` (clone, doctor_report, pack_report, pharmacy_report, stockist_revoked, practitioner_licence_revoked, volume, stock_mismatch), `ref`, `detail`, `created_at` |
| `audit_log` | Hash chain | `seq`, `event`, `payload_hash`, `prev_hash`, `hash`, `at` |

`rx_id_hash = sha256(rx_id)` hex. `verify_token_hash = sha256(token)` hex, where `token` is the 16 random bytes (base64url) in the Prescription QR. `content_hash` is defined in [`packages/shared/src/rx-hash.ts`](../packages/shared/src/rx-hash.ts). `phone_hash = sha256(E.164 phone + PHONE_PEPPER)` hex.

## 3. Patient vault (IndexedDB, Tier 3a)

Database `meditrust-vault`, version 1. Owned by M2.

| Store | Key | Value |
| --- | --- | --- |
| `profile` | `"me"` | `{ did, displayName, ageBand, weightKg, language, sessionToken }` |
| `credentials` | `credentialId` | `VaultCredential` (see `packages/shared/src/api.ts`): raw credential string, decoded claims, schemaId, issuer, receivedAt, pdf `{cid, key}` |
| `receipts_index` | `batchNo` | `credentialId[]` — receipts containing that batch, for recall matching |
| `recalls_seen` | `batchNo` | `{ recalledAt, alertedAt }` |
| `consents` | auto id | `{ requestId, verifierName, purpose, disclosed[], at }` — the patient's own consent log |

## 4. IPFS objects (Tier 2)

All encrypted with AES-256-GCM before upload. Format: `iv (12 bytes) || ciphertext || tag (16 bytes)`.
The CID goes into the credential; the key never goes to IPFS.

| Object | Key holder | Content |
| --- | --- | --- |
| Prescription PDF | Patient vault (from outbox) and the printed QR fragment | Printable prescription |
| Bill PDF | Patient vault | Printable bill |
| Doctor register photo | Backend (served via `/api/doctors/{did}` and `/api/doctor-checks/{id}` as data URL) | JPEG ≤ 200 KB, referenced by the PractitionerLicence `photo_cid` |
| Batch serial manifest | Backend | JSON `{ batchNo, serials[], leafAlgorithm }` |

## 5. Merkle trees for packs

- Serial format: `<batchNo>-<6-digit index>`, e.g. `PX22-000007`.
- Leaf: `sha256("mt-pack:" + batchNo + ":" + serial)` (hex, lowercase).
- Node: `sha256(leftHex + rightHex)` over the concatenated hex strings; an odd node is paired with itself.
- Root goes into `serial_merkle_root` of `mt-batch-v1`.
- Proof: ordered list of `"L:<hex>"` / `"R:<hex>"` — the sibling and which side it sits on.
- Reference implementation: `packages/shared/src/merkle.ts` (M4 owns it; M3 uses it read-only).

## 6. QR payloads

Every QR is a string `mt:<kind>:<base64url(JSON)>`. Codecs live in
[`packages/shared/src/qr.ts`](../packages/shared/src/qr.ts). Never put credentials or PII in a QR
except the paper-fallback link.

| Kind | Shown by | Scanned by | JSON | Max life |
| --- | --- | --- | --- | --- |
| `req` | Pharmacy app, insurer/employer page | Patient vault | `{ "v": 1, "rid": "<requestId>", "api": "<backend base URL>" }` | 120 s |
| `pat` | Patient vault ("My ID") | Doctor app, hospital billing | `{ "v": 1, "did": "<patient DID>" }` | until rotated |
| `doc` | Doctor app, clinic door, ID badge (**permanent Doctor Identity QR**) | Patient / pharmacist phone camera → verify-web | `{ "v": 1, "did": "<doctor DID>" }` | permanent (while the DID exists) |
| `rx` | Patient vault, printed prescription (**unique Prescription Verification QR**) | Pharmacy app, anyone → verify-web | `{ "v": 1, "t": "<16-byte random token, base64url>" }` | prescription life |
| `pack` | Printed on the pack | Pharmacy app, anyone (verify-web) | `{ "v": 1, "s": "<serial>", "b": "<batchNo>", "p": ["L:<hex>", "R:<hex>"] }` | product life |

Pack, Doctor Identity and Prescription QRs are wrapped in a URL so a normal phone camera opens
verify-web: `https://<verify-web host>/p/<payload>`, `/d/<payload>` and `/r/<payload>`.

The two doctor-related QRs never merge: the Doctor Identity QR answers "who is this doctor and are
they licensed now", the Prescription QR answers "is this prescription genuine, authorised and still
usable". The Prescription QR's token is not the `rx_id` and the backend stores only its hash.

Paper prescription fallback: `https://<verify-web host>/rx#cid=<cid>&k=<base64url key>` (the key
after `#` is never sent to a server).

## 7. Purpose → disclosure map

Fixed in [`packages/shared/src/disclosure.ts`](../packages/shared/src/disclosure.ts). The backend
rejects a response that discloses fields outside its purpose; the vault pre-selects exactly these.

| Purpose | Accepted schema | Disclosed (plus all non-disclosable fields) |
| --- | --- | --- |
| `dispense` | `mt-rx-v1` | drug_generic, strength, form, dosage, quantity_total, max_per_fill, patient_name, age_band, weight_kg, prescriber_name, prescriber_reg_no (always: rx_id, hospital_name, schedule, prescriber_did, issued_at, content_hash, doctor_authz_id; never: diagnosis, pdf_cid, content_salt) |
| `claim-insurer` | `mt-bill-v1` | items, patient_name, diagnosis_code, batch_nos |
| `claim-employer` | `mt-bill-v1` | (nothing extra: bill_no, issuer_type, bill_date, amount_total, gstin are always shown) |
| `claim-gst` | `mt-bill-v1` | gst_amount |
| `doctor-licence` | `mt-practitioner-licence-v1` | qualification, specialty, photo_cid (always: full_name, reg_no, council, register_source) |
| `doctor-affiliation` | `mt-doctor-affiliation-v1` | department, designation (always: doctor_name, practitioner_reg_no, hospital_name, prescribing_rights) |
| `rx-authorisation` | `mt-practitioner-licence-v1` | nothing extra — the doctor's DID proof for one prescription (nonce = content_hash, audience = hospital DID) |
| `affiliation-onboarding` | `mt-practitioner-licence-v1` | registration_date, qualification, specialty, photo_cid — hospital checks the licence before affiliating |
