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
├── issuance/             prescriptions, licences, batches (Merkle), bills, receipts, vault outbox
├── presentations/        broker: requests, respond (disclosure.ts), Setu create + verify, rules
├── dispensing/           refill counter (atomic), dispense, revoke at zero
├── packs/                verify, sales, scans, clone rules, stock
├── recalls/              revoke batch, feed
├── doctor-checks/        sessions, checks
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
| `issuer_licence_active` | issuing doctor's licence still active (cached from `licences`) | `LICENCE_REVOKED` |
