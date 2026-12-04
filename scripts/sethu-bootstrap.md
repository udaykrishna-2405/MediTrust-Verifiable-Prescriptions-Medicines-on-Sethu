# Sethu bootstrap checklist (Uday, once, before going live)

Follow in order, **once**, by hand (Console or one-off requests). Record ids in the team's private
`.env` (never commit). Tick here with the date — no secrets, URLs or keys in this file. Every call
uses `Authorization: Bearer <SETHU_API_KEY>` against `SETHU_API_BASE` from the Team Guide.

> Never script these steps in a loop and never run them from tests: DIDs, issuer slots, schemas and
> credentials are quota-limited (50 DIDs created, 20 active, 5 issuers, 10 schemas, 500 credentials).
> Use fictional test data only. Everything works without this on `SETHU_MOCK=true`.

## 1. Access
- [x] Team API key received (`sk_sethu_…`); stored only in the backend `.env` (2026-12-04)
- [x] `GET /health` and `GET /v1/schemas/approved` work (smoke test) (2026-12-04)

## 2. DIDs — `POST /v1/dids {subject_type, label, role}` (5 issuers + 2 holders)
- [x] `Health_Regulator_TN` — `Organization`, issuer — T0 health IDs and T1 licences (**demo regulator**) → `DID_REGULATOR` (2026-12-04)
- [x] `Dr_A` — `Human`, issuer — T2 orders → `DID_DR_A` (2026-12-04)
- [x] `Apex_Diagnostics` — `Organization`, issuer — T3 test reports → `DID_LAB` (2026-12-04)
- [x] `Pharmacy_X` — `Organization`, issuer — T3 receipts, holds T4 and invoices → `DID_PHARMACY_X` (2026-12-04)
- [x] `PharmaCo` — `Organization`, issuer — T4 batches, T3 invoices, asset owner → `DID_PHARMACO` (2026-12-04)
- [x] `Dr_B` — `Human`, holder only (suspension demo) → `DID_DR_B` (2026-12-04)
- [x] `Pharmacy_Y` — `Organization`, holder only, never licensed ("not licensed" demo) → `DID_PHARMACY_Y` (2026-12-04)
- (Patient DIDs are created by the backend at sign-up and by the seed: budget 2 + live sign-ups.)

## 3. Schemas — `POST /v1/schemas`
For each file in `schemas/`: `schema_id`, `name`, `version`, `credential_type`, `author_did`,
`json_schema` (whole file), `disclosable` (from `schemas/registry.json`).
- [x] `sudophish-healthid-v1` (author `DID_REGULATOR`) — SD-JWT (2026-12-04)
- [x] `sudophish-licence-v1` (author `DID_REGULATOR`) — SD-JWT (2026-12-04)
- [x] `sudophish-order-v1` (author `DID_DR_A`) — SD-JWT (2026-12-04)
- [x] `sudophish-record-v1` (author `DID_LAB`) — SD-JWT (2026-12-04)
- [x] `sudophish-batch-v1` (author `DID_PHARMACO`) — VC-JWT (empty `disclosable`) (2026-12-04)
- [ ] An organiser approves all five (registered 2026-12-04, status pending); `GET /v1/schemas/{id}` shows `active`

## 4. Issuer approval — `POST /v1/issuers {issuer_did, schema_id}`
- [ ] `DID_REGULATOR` for `sudophish-healthid-v1` and `sudophish-licence-v1`
- [ ] `DID_DR_A` for `sudophish-order-v1`
- [ ] `DID_LAB`, `DID_PHARMACY_X` and `DID_PHARMACO` for `sudophish-record-v1`
- [ ] `DID_PHARMACO` for `sudophish-batch-v1`
- [ ] `GET /v1/issuers/{did}/schemas/{id}` shows Approved for every pair (the seed checks this too)

## 5. Seed (through our backend, once)
`SETHU_MOCK=false npm run seed -w @meditrust/backend` — refuses to run if any approval is missing.
It issues the licences in `demo/fixtures.json` (Dr A, Dr B, Apex, Pharmacy X, PharmaCo; **not**
Pharmacy Y), creates the two demo patients and their health IDs. About 9 credentials, 2 DIDs.
- [ ] Seed finished; `GET /v1/credentials?role=issued&did=<DID_REGULATOR>` lists them

## 6. Dry run (counts against quota — once)
- [ ] Doctor scans Asha's My ID QR → medicine order → Pharmacy X dispenses 5 of 10 → receipt in vault
- [ ] Suspend Dr B's licence, try to order as Dr B (blocked), reinstate
- [ ] PharmaCo creates a batch → dispatch to Pharmacy X (invoice issued) → dispatch to Pharmacy Y (refused) → recall → vault alert

## Error codes you may see
`UNAUTHORIZED`, `VALIDATION_FAILED`, `NOT_FOUND`, `SCHEMA_NOT_APPROVED`, `ISSUER_NOT_APPROVED`,
`CHAIN_REJECTED`, `RATE_LIMITED` (the client waits `Retry-After`), `CHAIN_UNAVAILABLE` (read the
state before repeating a write), `QUOTA_EXCEEDED`, `KEY_PAUSED`.
