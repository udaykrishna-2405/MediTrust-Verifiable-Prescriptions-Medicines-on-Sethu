# Credential schemas (contract v1.0)

Five schemas ([decisions 010](../docs/decisions/010-light-four-triangles.md) and [011](../docs/decisions/011-health-id-invoices-simple-login.md)).
Schema ids are **unique across the whole Sethu chain**, so ours start with `sudophish-`. These
files are the source of truth for claim names; `packages/shared/src/credentials.ts` mirrors them
and `registry.json` lists issuers, disclosable claims and revoke / suspend reasons.

| Triangle | Schema id | Credential type | Format | Issuer DID (issuer approval) | Holder |
| --- | --- | --- | --- | --- | --- |
| T0 Health ID | `sudophish-healthid-v1` | `HealthIdCredential` | SD-JWT | Health_Regulator_TN (demo regulator) | Patient |
| T1 Licences | `sudophish-licence-v1` | `LicenceCredential` | SD-JWT | Health_Regulator_TN (demo regulator) | Doctor, lab, pharmacy, manufacturer |
| T2 Doctor order | `sudophish-order-v1` | `DoctorOrderCredential` | SD-JWT | Dr_A (the doctor's own DID) | Patient |
| T3 Report, receipt, invoice | `sudophish-record-v1` | `HealthRecordCredential` | SD-JWT | Apex_Diagnostics, Pharmacy_X, PharmaCo (invoices) | Patient; pharmacy for invoices |
| T4 Medicine batch | `sudophish-batch-v1` | `MedicineBatchCredential` | VC-JWT | PharmaCo | Receiving pharmacy |

## Registering on Sethu

`POST /v1/schemas` with `schema_id`, `name`, `version`, `credential_type`, `author_did` (the issuer
DID), `json_schema` (the whole file) and `disclosable` (from `registry.json`). A non-empty
`disclosable` list gives an SD-JWT credential; an empty list gives a plain VC-JWT. Then wait for an
organiser to approve it (`status: active`) and request issuer status with `POST /v1/issuers`.
Step by step: [`scripts/sethu-bootstrap.md`](../scripts/sethu-bootstrap.md).

## Rules

- Only **top-level** claims can be disclosable (Sethu rule); keep schemas flat.
- Files are never in claims: a credential carries `*_ref` + `*_sha256`; the ciphertext lives in our Postgres.
- Whole numbers up to 2^53 − 1 are allowed in claims; money stays a string (`"62.00"`).
- No real personal data in the sandbox: made-up names only.
- Only the issuer revokes or suspends. Revocation is permanent; suspension is reversible.
- Before bootstrap these files may change freely; after bootstrap a change needs a `-v2` id.

## Demo labelling

Licences come from `Health_Regulator_TN`, a DID **we** create. It is not a real council or drug
controller. Licences and health IDs carry `register_source = "DEMO-SEED"` and every licence screen says "Demo regulator".
