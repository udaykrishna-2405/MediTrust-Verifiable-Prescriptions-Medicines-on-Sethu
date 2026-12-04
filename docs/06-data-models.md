# 06 · Data models

**Four places hold data: Sethu (DIDs, status, asset hashes), IPFS (encrypted files), the patient's
phone (credentials) and our Postgres (hashes, counters, logs). This file fixes the exact shapes so
modules agree.**

## 1. Credential claims

The authoritative definitions are the JSON Schemas in [`schemas/`](../schemas) (with
[`registry.json`](../schemas/registry.json)) and the types in
[`packages/shared/src/credentials.ts`](../packages/shared/src/credentials.ts). A test checks they agree.

| Kind of value | Encoding | Example |
| --- | --- | --- |
| Date | `YYYY-MM-DD` string | `"2028-03-31"` |
| Date-time | ISO 8601 UTC string | `"2026-12-05T04:30:00Z"` |
| Count | Whole number (Sethu allows ≤ 2^53 − 1) | `10` |
| Decimal | Number | `14.5` |
| Money | Rupees, 2 decimals, **string** | `"62.00"` |
| List | Array of strings | `["PX22","SR13"]` |
| Enum | String from the listed values | `"H1"` |

Only top-level claims can be disclosable (Sethu rule), so schemas are flat.

## 2. Postgres (backend, Tier 3b)

[`services/backend/db/schema.sql`](../services/backend/db/schema.sql), 22 tables. No diagnoses,
results, patient names or plaintext phones.

| Area | Tables | What they hold |
| --- | --- | --- |
| People | `users`, `patients`, `webauthn_credentials` | Staff and their DID; patient DID + phone hash; doctor passkeys bound to the doctor DID |
| T1 | `licences` | Mirror for listing; Sethu status is the truth |
| T2 | `order_drafts`, `doctor_authorisations`, `orders` | Encrypted 5-min drafts; passkey approvals; **fill counter** (`quantity_left`, `fills`), verify-token hash |
| Sharing | `presentation_requests`, `vault_outbox` | Broker state; credentials waiting for the vault |
| T3 | `records`, `dispenses` | Record index with `batch_nos`; dispense rows |
| T4 | `batches`, `batch_dispatches`, `pack_sales`, `pack_scans`, `recalls`, `stock_returns` | Batch + asset id + Merkle root; one dispatch per pharmacy; sales, scans, recalls |
| Logs | `status_changes`, `doctor_checks`, `reports`, `alerts`, `audit_log` | Reasons for revoke / suspend / reinstate; live checks; reports; hash chain |

**Where the "10 tablets, 5 per visit" counter lives:** `orders.quantity_left` in our Postgres. Sethu
holds the signed order and its status; when the counter reaches 0 the backend revokes the order on
Sethu, so every pharmacy sees it as finished.

## 3. Patient vault (IndexedDB, Tier 3a)

Database `meditrust-vault`, version 2. Owned by P3.

| Store | Key | Value |
| --- | --- | --- |
| `profile` | `"me"` | `{ did, displayName, ageBand, weightKg, language, sessionToken }` |
| `credentials` | `credentialId` | `VaultCredential`: raw SD-JWT, decoded claims, schemaId, issuer, status, report `{cid, key}` |
| `batch_index` | `batchNo` | `credentialId[]` — receipts that list that batch, for recall matching |
| `alerts_seen` | `alertId` | `{ seenAt }` |
| `consents` | auto id | `{ requestId, verifierName, purpose, disclosed[], at }` — the patient's own consent log |

## 4. IPFS objects (Tier 2)

AES-256-GCM before upload: `iv (12) || ciphertext || tag (16)`. The CID goes into the credential;
the key never goes to IPFS.

| Object | Key holder | Referenced by |
| --- | --- | --- |
| Full lab report PDF | Patient vault (delivered with the record) | `report_cid` in `sudophish-record-v1` |
| Doctor register photo | Backend (served as a data URL on the Doctor QR page) | `photo_cid` in `sudophish-licence-v1` |

## 5. Merkle trees and batch assets

- Serial: `<batchNo>-<6-digit index>`, e.g. `PX22-000007`.
- Leaf: `sha256("mt-pack:" + batchNo + ":" + serial)`; node: `sha256(leftHex + rightHex)`; an odd node pairs with itself.
- Root → `serial_merkle_root` of `sudophish-batch-v1` and inside the asset metadata.
- Asset: `asset_id = "sudophish-batch-<batchNo>"`, `metadata_hash = "0x" + sha256(canonicalJson({batchNo, brand, generic, formulationVersion, mfgDate, expiryDate, packCount, merkleRoot}))` (`sha256Hex`, `canonicalJson` in `order-hash.ts`).
- Proof: ordered `"L:<hex>"` / `"R:<hex>"` siblings. Reference: `packages/shared/src/merkle.ts`.

## 6. Order content hash

`content_hash = sha256(canonicalJson({ v: 1, issuer_did (doctor), holder_did (patient), issued_at,
salt, claims }))`, with `claims` = every order claim except `content_hash`, `content_salt`,
`doctor_authz_id`. Keys sorted at every level. WebAuthn challenge = the 32 raw bytes. The 32-byte
salt is never disclosed to pharmacies or labs, so hidden fields cannot be guessed.
Reference: `packages/shared/src/order-hash.ts`.

## 7. QR payloads

Every QR is `mt:<kind>:<base64url(JSON)>`. Codecs: [`packages/shared/src/qr.ts`](../packages/shared/src/qr.ts).

| Kind | Shown by | Scanned by | JSON | Life |
| --- | --- | --- | --- | --- |
| `req` | Pharmacy, lab or doctor app | Patient vault | `{ v: 1, rid, api }` | 120 s |
| `pat` | Vault ("My ID") | Doctor app | `{ v: 1, did }` | until rotated |
| `doc` | Doctor app, clinic door, badge (**Doctor Identity QR**, T1) | Anyone → verify-web `/d/` | `{ v: 1, did }` | permanent |
| `ord` | Vault, printed slip (**Order QR**, T2) | Pharmacy, lab, anyone → verify-web `/o/` | `{ v: 1, t: <16-byte random token> }` | order life |
| `pack` | Printed on the pack (T4) | Pharmacy, anyone → verify-web `/p/` | `{ v: 1, s, b, p: ["L:<hex>", …] }` | product life |

The Order QR token is not the `order_id`; the backend stores only its hash.

## 8. Purpose → disclosure map

Fixed in [`packages/shared/src/disclosure.ts`](../packages/shared/src/disclosure.ts); the backend
rejects anything more and the vault pre-selects exactly these.

| Purpose | Schema | Verifier | Disclosed | Never |
| --- | --- | --- | --- | --- |
| `dispense` | order | Pharmacy | drug, strength, form, dosage, quantities, patient name, age band, weight | diagnosis, salt, tests |
| `run-test` | order | Lab | tests, notes, patient name, age band | diagnosis, salt, medicine fields |
| `report-to-doctor` | record | Doctor | patient name, order id, tests, result, report, items, batch nos | amounts, GSTIN |
| `claim-insurer` | record | Insurer | patient name, order id, tests, items, amounts, GSTIN | result, report, batch nos |
| `claim-employer` | record | Employer | patient name, amounts, GSTIN | everything medical |
| `doctor-licence` | licence | Public (live check) | qualification, specialty, photo | address, GSTIN |

Always-shown claims (order id, order type, doctor name and reg no, schedule, content hash, etc.) are
listed per schema in `schemas/registry.json`.
