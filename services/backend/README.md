# Backend — `services/backend`

**Owner:** Uday (backend, Sethu, DB, tests) · **Port:** 4000 ·
**Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** implement `contracts/openapi.yaml` exactly, be the **only** component that talks to Sethu
(the API key never leaves this service), and store no readable patient health data.

## Run

```bash
cp ../../.env.example ../../.env        # defaults work locally (mock Sethu)
npm run db:init                          # optional: the server also creates tables on start (idempotent)
npm run seed                             # demo data; --reset wipes first (mock mode only)
npm run dev                              # http://localhost:4000, GET /api/health
npm test                                 # full demo journey on DATABASE_URL_TEST (15 steps)
```

## Layout

```
src/
├── index.ts / app.ts     initDb, sweeper (expired drafts, requests, checks), Express app, CORS, errors
├── config.ts             zod env (.env loaded from here or the repo root)
├── db.ts                 pg pool: q, one, tx
├── audit.ts              hash-chained audit log (advisory lock) + verify
├── auth/                 email + password (scrypt), sessions (sha256 tokens)
├── sethu/
│   ├── client.ts         SethuClient interface — the Team Guide's /v1 endpoints, error map, verify checks
│   ├── live.ts           REST: Bearer key, one rate-limited queue, Retry-After, response normalisers
│   ├── mock.ts           Real Ed25519 SD-JWT + KB-JWT, state in the sethu_mock table, instant approvals
│   └── schemas.ts        registry → schema definitions
├── modules/
│   ├── healthid.ts       T0 issue at sign-up
│   ├── licences.ts       T1 issue / list / check / mine (photo stored encrypted)
│   ├── presentations.ts  broker: requests, consent response, Sethu presentation + /v1/verify, our rules
│   ├── orders.ts         T2: draft (needs verified health ID) → doctor confirms hash → sealed approval → issue; Order QR verify
│   ├── fulfilment.ts     dispense (atomic counter, receipt, revoke at 0, compensation); lab report (encrypted PDF)
│   ├── lifecycle.ts      revoke / suspend / reinstate (issuer only), public revocation feed
│   ├── batches.ts        T4: Merkle packs, assets, dispatch (licence check, invoice), stock, packs, returns, recalls
│   ├── vault.ts          held credentials (+ report keys, Order QRs), inbox, alerts
│   ├── doctors.ts        Doctor Identity profile, live checks (match code, approved from the doctor's signed-in account)
│   ├── records.ts        records an organisation issued (receipts, reports, invoices)
│   ├── files.ts          encrypted file store
│   └── regulator.ts      public reports, alerts, audit verify
├── scripts/db-init.ts
└── seed.ts               demo/fixtures.json; live mode reuses DID_* and checks every approval first
db/schema.sql             idempotent Postgres schema (RLS enabled on every table)
test/demo.test.ts         end-to-end journey incl. attacks (forged confirmation, other doctor, tampered seal)
```

## Non-negotiables

- Validate every body with the zod schemas from `@meditrust/shared` (generated with the contract).
- Never log credentials, presentations, passwords, emails, names, diagnoses or the Sethu key.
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
| `doctor_approval` | the stored approval's HMAC seal (SERVER_SECRET) over id, doctor DID, `content_hash` and time verifies | `AUTHORISATION_MISMATCH` |
| `doctor_licence_active` | issuing doctor's licence status now. Inactive since issue: H1/X fail; others pass with `order.prescriberReviewRequired = true` and need `pharmacistReviewedPrescriber` | `PRESCRIBER_LICENCE_BLOCKS_SCHEDULE` / `PRESCRIBER_REVIEW_REQUIRED` |

Issuance gates for an order (draft and again at approval): a verified `patient-identity` request for the same patient (`HEALTH_ID_REQUIRED`) · the doctor's licence is `active` on Sethu
(`LICENCE_INACTIVE` / `LICENCE_MISSING`) · draft unused and < 5 min old (`DRAFT_EXPIRED`,
`DRAFT_ALREADY_USED`) · the confirmed hash equals the draft's (`AUTHORISATION_MISMATCH`) · only the drafting doctor can issue (`NOT_FOUND`).

Dispatch gates for a batch: the manufacturer's and the receiving pharmacy's licences are `active` (`NOT_LICENSED`); dispense is blocked if the maker's licence is no longer active (`MAKER_NOT_LICENSED`); the asset's current owner
is the manufacturer or the expected holder (`expected_owner_did`).
