# Sethu bootstrap checklist (P2, day one)

Follow in order, **once**, by hand (Console or one-off requests). Record ids in the team's private
`.env` (never commit). Tick here with the date — no secrets, URLs or keys in this file. Every call
uses `Authorization: Bearer <SETHU_API_KEY>` against `SETHU_API_BASE` from the Team Guide.

> Never script these steps in a loop and never run them from tests: DIDs, issuer slots, schemas and
> credentials are quota-limited (50 DIDs created, 20 active, 5 issuers, 10 schemas, 500 credentials).
> Use fictional test data only.

## 1. Access
- [ ] Team API key received (`sk_sethu_…`); stored only in the backend `.env` of P1 and P2
- [ ] `GET /v1/schemas/approved` works (smoke test; also shows schemas other teams made reusable)

## 2. DIDs — `POST /v1/dids` (5 issuers + 2 holders)
- [ ] `Health_Regulator_TN` — `Organization` — issuer of T1 (our **demo regulator**; label it "Demo regulator" everywhere) → `DID_REGULATOR`
- [ ] `Dr_A` — `Human` — issuer of T2 → `DID_DR_A`
- [ ] `Apex_Diagnostics` — `Organization` — issuer of T3 test reports → `DID_LAB`
- [ ] `Pharmacy_X` — `Organization` — issuer of T3 receipts, holder of T4 → `DID_PHARMACY_X`
- [ ] `PharmaCo` — `Organization` — issuer of T4, asset creator → `DID_PHARMACO`
- [ ] `Dr_B` — `Human` — holder only (suspension demo) → `DID_DR_B`
- [ ] `Pharmacy_Y` — `Organization` — holder only, never licensed ("not licensed" demo) → `DID_PHARMACY_Y`
- [ ] Check each with `GET /v1/resolve/{did}`
- (Patient DIDs, `Human`, are created by the backend on first OTP login — budget 4 for the demo.)

## 3. Schemas — `POST /v1/schemas`
For each file in `schemas/`: body = `schema_id`, `name`, `version`, `credential_type`,
`author_did` (the issuer below), `json_schema` (whole file), `disclosable` (from `schemas/registry.json`).
- [ ] `sudophish-licence-v1` (author `DID_REGULATOR`) — SD-JWT
- [ ] `sudophish-order-v1` (author `DID_DR_A`) — SD-JWT
- [ ] `sudophish-record-v1` (author `DID_LAB`) — SD-JWT
- [ ] `sudophish-batch-v1` (author `DID_PHARMACO`) — VC-JWT (empty `disclosable`)
- [ ] Ask an organiser to approve all four; confirm `status: active` in `GET /v1/schemas/approved`

## 4. Issuer approval — `POST /v1/issuers` (Requested → Approved)
- [ ] `DID_REGULATOR` for `sudophish-licence-v1`
- [ ] `DID_DR_A` for `sudophish-order-v1`
- [ ] `DID_LAB` and `DID_PHARMACY_X` for `sudophish-record-v1`
- [ ] `DID_PHARMACO` for `sudophish-batch-v1`
- [ ] All five show Approved

## 5. Seed credentials (5 licences — through our backend, not by hand)
Run the backend with `SETHU_MOCK=false` and use the regulator app (`/`) to issue licences from
`demo/fixtures.json`: Dr A, Dr B, Apex Diagnostics, Pharmacy X, PharmaCo. **Do not** license Pharmacy Y.
- [ ] 5 licences issued, `GET /v1/credentials?role=issued` on the regulator shows them

## 6. Dry run (counts against quota — once)
- [ ] One medicine order → dispense 5 of 10 → receipt in vault
- [ ] Suspend Dr B's licence, try to order as Dr B (blocked), reinstate
- [ ] Create batch PX22 → dispatch to Pharmacy X → recall → vault alert

## Error codes you may see
`VALIDATION_FAILED`, `NOT_FOUND`, `SCHEMA_NOT_APPROVED`, `ISSUER_NOT_APPROVED`, `CHAIN_REJECTED`,
`RATE_LIMITED` (wait `Retry-After`), `CHAIN_UNAVAILABLE`, `QUOTA_EXCEEDED`, `KEY_PAUSED`.
