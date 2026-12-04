# 03 · Sethu integration

**Sethu is the private CyStar / IIT Madras DID and verifiable-credential layer given to winter-school
teams (not the public "Setu" API platform). Only `services/backend` talks to it, with one team API
key kept server-side.** Source: the Sethu Hackathon Team Guide (private — its URLs and keys are
never copied into this repo; ask P2).

## 1. Principles we follow (from the guide and lectures)

1. **No personal data on-chain.** Sethu stores DIDs, schemas, issuer approvals, credential status
   and asset hashes. Credentials themselves travel off-chain to the holder.
2. **Test data only** in the sandbox: fictional names, phones and results.
3. **The key never leaves the backend** (`Authorization: Bearer sk_sethu_…`): not in apps, Git, logs or chat.
4. **Quotas are small** — 50 DIDs created, 20 active, 5 issuer DIDs, 10 schemas, 500 credentials,
   ~60 requests/min. Nothing creates DIDs or credentials in loops or tests.
5. **Schema ids are unique across the whole chain**, so ours start with `sudophish-`.

## 2. The API we use (`/v1`)

| Purpose | Call | Used by |
| --- | --- | --- |
| Create a DID | `POST /v1/dids` `{ subject_type: Human \| Organization \| NonHuman }` | Bootstrap; patient first login |
| Resolve a DID | `GET /v1/resolve/{did}` | Bootstrap checks, debugging |
| Register a schema | `POST /v1/schemas` `{ schema_id, name, version, credential_type, author_did, json_schema, disclosable }` | Bootstrap |
| Approved schemas | `GET /v1/schemas/approved` | Bootstrap, health check |
| Request issuer status | `POST /v1/issuers` (Requested → Approved by an organiser) | Bootstrap |
| Issue | `POST /v1/credentials` `{ issuer_did, schema_id, holder_did, claims, valid_until }` | Licences, orders, records, batches |
| List | `GET /v1/credentials?role=issued\|held` | Regulator list, vault fallback |
| Status | `GET /v1/credentials/{id}/status` | Doctor licence gate, Doctor QR page, verifier licence check |
| Revoke / suspend / reinstate | `POST /v1/credentials/{id}/revoke \| suspend \| reinstate` | Lifecycle (issuer only) |
| Present | `POST /v1/presentations` `{ credential_id, holder_did, disclose, nonce, audience }` | Presentation broker |
| Verify (public) | `POST /v1/verify` `{ credential, nonce, audience }` | Presentation broker |
| Assets | `POST /v1/assets`, `/v1/assets/{id}/transfer`, `/history`, `/proof-bundle` | T4 batches |

`/v1/verify` returns these checks, which our UI shows by name: `format`, `signature`,
`issuer_did_active`, `issuer_approved`, `schema_match`, `validity_period`, `revocation_status`,
`suspension_status`, `holder_binding`. We add our own rules after it (backend README).

Errors are `{ error: { code, message, detail } }`. Mapping to our codes is in
`services/backend/src/sethu/client.ts`: `VALIDATION_FAILED`, `NOT_FOUND`, `SCHEMA_NOT_APPROVED`,
`ISSUER_NOT_APPROVED`, `CHAIN_REJECTED`, `RATE_LIMITED` (honour `Retry-After`), `CHAIN_UNAVAILABLE`,
`QUOTA_EXCEEDED`, `KEY_PAUSED`.

## 3. Our footprint

| Kind | Items | Quota |
| --- | --- | --- |
| Issuer DIDs | `Health_Regulator_TN` (Org), `Dr_A` (Human), `Apex_Diagnostics` (Org), `Pharmacy_X` (Org), `PharmaCo` (Org) | 5 of 5 |
| Holder-only DIDs | `Dr_B`, `Pharmacy_Y`, demo patients (created at sign-up) | ~6 of 20 active |
| Schemas | `sudophish-healthid-v1`, `-licence-v1`, `-order-v1`, `-record-v1`, `-batch-v1` | 5 of 10 |
| Credentials (demo + rehearsals) | 5 licences + 2 health IDs + ~10 orders + ~10 records + ~4 batch dispatches per run | well under 500 |
| Assets | one per batch (PT10, PX22, SR13) plus one lot asset per dispatch | — |

| Schema | Issuer approval | Format | Disclosable |
| --- | --- | --- | --- |
| `sudophish-healthid-v1` | Regulator | SD-JWT | year_of_birth, age_band, gender, blood_group, emergency_contact |
| `sudophish-licence-v1` | Regulator | SD-JWT | qualification, specialty, address, gstin, photo_ref, photo_sha256 |
| `sudophish-order-v1` | Dr_A | SD-JWT | patient and medical fields, tests, content_salt (see `schemas/registry.json`) |
| `sudophish-record-v1` | Apex_Diagnostics, Pharmacy_X, PharmaCo | SD-JWT | everything except record id, type, issuer name, date |
| `sudophish-batch-v1` | PharmaCo | VC-JWT | none (all public) |

Bootstrap, step by step: [`scripts/sethu-bootstrap.md`](../scripts/sethu-bootstrap.md).

## 4. How each triangle maps to calls

- **T0 health ID:** `POST /v1/credentials` (issuer = regulator, holder = patient) at sign-up. The doctor
  verifies it through a presentation (`patient-identity`) before drafting an order.
- **T1 licence:** `POST /v1/credentials` (issuer = regulator, holder = licensee). Suspend / reinstate
  / revoke from the regulator app. Everyone else reads `GET …/status`.
- **T2 order:** status check of the doctor's licence → doctor's confirmation, sealed by us →
  `POST /v1/credentials` with issuer = **the doctor's DID**. When the fill counter reaches 0 or the
  doctor cancels: `POST …/revoke`.
- **T3 record:** after a verified presentation of the order, `POST /v1/credentials` with issuer = lab or pharmacy.
- **T4 batch:** `POST /v1/assets` (creator and owner = manufacturer, `metadata_hash = 0x + sha256`
  of the canonical batch metadata including the pack Merkle root). Dispatch = licence status check →
  `POST /v1/assets/{id}/transfer { new_owner_did, expected_owner_did }` → `POST /v1/credentials`
  (batch → pharmacy). Recall = revoke each dispatch credential; hold = suspend; release = reinstate.

## 5. Key custody

v1 uses Sethu's platform-held keys for every DID (decision 001), including patients. The doctor's
**sealed approval** is ours: no order is issued from that DID unless the doctor's own signed-in session
confirms its content hash, and the backend seals that approval (HMAC) so later edits are detected. v2: patient self-custody and the
doctor's key in the DID document (open questions 7, 11).

## 6. Mock mode

`SETHU_MOCK=true` runs an in-memory `MockSethuClient` with the same behaviour (status, suspension,
nonce/audience, disclosure, assets). All tests and all frontend work use it; live mode is for the
bootstrap, rehearsal and the demo.
