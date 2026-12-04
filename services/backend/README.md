# Backend — `services/backend`

**Owner:** P1 (core, Sethu client, orders) with P4 (batches, dispense, PII guard) · **Port:** 4000 ·
**Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** implement `contracts/openapi.yaml` exactly, be the **only** component that talks to Sethu
(the API key never leaves this service), and store no patient health data.

## Planned layout

```
src/
├── index.ts              Express app, CORS, error handler (ApiError format)
├── config.ts             env parsing with zod (.env.example)
├── auth/                 OTP, staff login, sessions, WebAuthn (doctor passkeys bound to the doctor DID)
├── sethu/
│   ├── client.ts         SethuClient interface (done — real /v1 endpoints from the Team Guide)
│   ├── live.ts           REST implementation: Bearer key, rate-limit queue, Retry-After, error map
│   └── mock.ts           In-memory implementation (SETHU_MOCK=true) — tests use this only
├── licences/             T1: issue, list, status (regulator)
├── orders/               T2: draft → passkey approval → issue from doctor DID; Order QR verify tokens
├── presentations/        broker: requests, respond (disclosure.ts), Sethu presentations + /v1/verify, our rules
├── fulfilment/           pharmacy dispense (atomic fill counter) → receipt; lab report → test_report (T3)
├── lifecycle/            revoke / suspend / reinstate (issuer only), status_changes log
├── batches/              T4: Merkle, Sethu asset create/transfer/history, dispatch credential, recalls, packs, stock
├── vault/                outbox, held credentials, recall alerts (receipt batch_nos × recalled batches)
├── doctors/              Doctor Identity profile, live checks with match code
├── regulator/            alerts, reports
├── audit/                hash chain + verify
└── seed.ts               demo users + data from demo/fixtures.json (reuses DIDs from .env)
db/schema.sql             Postgres schema (done — loads in Postgres 16)
```

## Non-negotiables

- Validate every body with the zod schemas from `@meditrust/shared` (generated with the contract).
- Never log credentials, presentations, OTPs, phones, names, diagnoses or the Sethu key.
- `SETHU_MOCK=true` must behave like live (status, suspension, nonce, audience, disclosure, assets).
- In live mode the seed **reuses** DIDs from `.env`; it never creates DIDs. No live calls in tests.
- Respect ~60 Sethu requests/min: one queue for all Sethu calls; on `RATE_LIMITED` wait `Retry-After`.
- Fill counter: `UPDATE orders SET quantity_left = quantity_left - $1, fills = fills + 1 WHERE order_id_hash = $2 AND quantity_left >= $1 AND quantity_left - $1 >= 0 RETURNING quantity_left`.
  When it returns 0, revoke the order on Sethu (`used_up`) in the same request.

## MediTrust rules after Sethu's `/v1/verify` passes

Sethu checks format, signature, issuer DID active, issuer approved, schema match, validity period,
revocation, suspension and holder binding. We add:

| Check name | Rule | Error code |
| --- | --- | --- |
| `nonce`, `audience` | equal to our presentation request | `VALIDATION_FAILED` |
| `verifier_licensed` | requesting org's T1 licence is active (pharmacy for `dispense`, lab for `run-test`, doctor for `report-to-doctor`) | `VERIFIER_NOT_LICENSED` |
| `schema_matches` | credential schema = `DISCLOSURE[purpose].schemaId`; `order_type` fits the purpose | `WRONG_SCHEMA` / `WRONG_ORDER_TYPE` |
| `disclosure_allowed` | `isDisclosureAllowed(purpose, disclose)` | `DISCLOSURE_NOT_ALLOWED` |
| `fills_left` | medicine: `quantity_left > 0`; test: not yet reported | `ORDER_USED_UP` |
| `doctor_passkey` | stored assertion verifies with the passkey bound to the issuer DID and its challenge = `content_hash` | `AUTHORISATION_MISMATCH` |
| `doctor_licence_active` | issuing doctor's licence status now. Inactive since issue: H1/X fail; others pass with `order.prescriberReviewRequired = true` and need `pharmacistReviewedPrescriber` | `PRESCRIBER_LICENCE_BLOCKS_SCHEDULE` / `PRESCRIBER_REVIEW_REQUIRED` |

Issuance gates for an order (draft and again at approval): the doctor's licence is `active` on Sethu
(`LICENCE_INACTIVE` / `LICENCE_MISSING`) · draft unused and < 5 min old (`DRAFT_EXPIRED`,
`DRAFT_ALREADY_USED`) · passkey bound to the doctor's DID (`PASSKEY_NOT_BOUND`).

Dispatch gates for a batch: the receiving pharmacy's licence is `active`; the asset's current owner
is the manufacturer or the expected holder (`expected_owner_did`).
