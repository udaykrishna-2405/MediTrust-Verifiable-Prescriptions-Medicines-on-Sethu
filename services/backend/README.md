# Backend — `services/backend` (M4)

**Owner:** Person 4 · **Port:** 4000 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** implement `contracts/openapi.yaml` exactly, be the only component that talks to Setu and
IPFS, and store no patient health data.

## Planned layout

```
src/
├── index.ts              Express app, CORS, error handler (ApiError format)
├── config.ts             env parsing with zod (.env.example)
├── auth/                 OTP, staff login, sessions, WebAuthn
├── setu/
│   ├── client.ts         SetuClient interface (done — see docs/03 §3)
│   ├── live.ts           REST implementation (Bearer JWT + API key)
│   └── mock.ts           In-memory implementation (SETU_MOCK=true)
├── ipfs/                 Kubo client + AES-256-GCM helpers
├── issuance/             prescriptions (draft → authorise), practitioner + pharmacy licences, affiliations, batches (Merkle), bills, receipts, vault outbox
├── doctor-authz/         content hash (shared rx-hash.ts), passkey ↔ doctor DID, DID proof, stored authorisations, rx-verify tokens
├── presentations/        broker: requests, respond (disclosure.ts), Setu create + verify, rules
├── dispensing/           refill counter (atomic), dispense, revoke at zero
├── packs/                verify, sales, scans, clone rules, stock
├── recalls/              revoke batch, feed
├── doctors/              public profile (Doctor Identity QR), live checks with match code
├── regulator/            alerts, stock vs sales, reports
├── audit/                hash chain + verify
└── seed.ts               demo users + data from demo/fixtures.json
db/schema.sql             Postgres schema (done)
```

## Non-negotiables

- Validate every body with the `zod` schemas from `@meditrust/shared`.
- Never log credentials, presentations, OTPs, phones, names or diagnoses.
- `SETU_MOCK=true` must give the same behaviour as live (revocation, nonce, audience, disclosure).
- In live mode the seed **reuses** DIDs from `.env`; it never creates DIDs.
- Refill decrement: `UPDATE prescriptions SET quantity_left = quantity_left - $1 WHERE rx_id_hash = $2 AND quantity_left >= $1 RETURNING quantity_left`.

## MediTrust verification rules (after Setu says Pass)

| Check name | Rule | Error code |
| --- | --- | --- |
| `verifier_licensed` | `dispense`: requesting pharmacist's org has an active `PharmacyLicence` | `VERIFIER_NOT_LICENSED` |
| `schema_matches` | credential schema = `DISCLOSURE[purpose].schemaId` | `WRONG_SCHEMA` |
| `disclosure_allowed` | `isDisclosureAllowed(purpose, disclose)` | `DISCLOSURE_NOT_ALLOWED` |
| `not_expired` | Rx `valid_until` ≥ today | `RX_EXPIRED` |
| `not_cancelled` | Rx status ≠ cancelled | `RX_CANCELLED` |
| `refills_left` | `quantity_left > 0` | `RX_USED_UP` |
| `doctor_passkey` | stored assertion verifies with the passkey bound to `prescriber_did`, and its challenge = the credential's `content_hash` | `AUTHORISATION_MISMATCH` |
| `doctor_did_proof` | stored DID proof verifies on Setu with nonce = `content_hash`, audience = issuing hospital DID, holder = `prescriber_did` | `AUTHORISATION_MISMATCH` |
| `prescriber_licence_active` | `PractitionerLicence` of `prescriber_did` still active. If it became inactive after `issued_at`: H1/X fail, others pass with `rx.prescriberReviewRequired = true` and need `pharmacistReviewedPrescriber` | `PRESCRIBER_LICENCE_BLOCKS_SCHEDULE` / `PRESCRIBER_REVIEW_REQUIRED` |

Issuance gates (draft and again at authorise): doctor has own DID · active `PractitionerLicence`
(`PRACTITIONER_LICENCE_INACTIVE` / `_MISSING`) · active `DoctorAffiliation` from this hospital
(`AFFILIATION_REVOKED`) with `prescribing_rights = yes` (`NO_PRESCRIBING_RIGHTS`) · draft unused and
< 10 min old (`DRAFT_EXPIRED`, `DRAFT_ALREADY_USED`) · passkey bound to that DID (`PASSKEY_NOT_BOUND`).
