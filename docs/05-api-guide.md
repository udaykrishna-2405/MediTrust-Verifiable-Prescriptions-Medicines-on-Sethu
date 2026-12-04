# 05 · API guide

**Every app talks to one backend through the endpoints below. The machine-readable contract is
[`contracts/openapi.yaml`](../contracts/openapi.yaml); this page explains who calls what and when.**

Base URL: `http://localhost:4000/api` (dev). All bodies are JSON. Auth is a bearer session token
from the login endpoints: `Authorization: Bearer <token>`.

## Roles

| Role | Logs in via | Apps |
| --- | --- | --- |
| `patient` | Phone OTP | vault |
| `doctor` | Email + password, then a passkey bound to the doctor's own DID | doctor |
| `hospital_admin` | Email + password | doctor (prescribers tab) |
| `pharmacist` | Email + password | pharmacy |
| `regulator` | Email + password | regulator |
| `manufacturer` | Email + password | regulator (manufacturer tab) |
| public | none | verify-web |

## Endpoints by caller

Flow numbers refer to [docs/01 §6](01-product-spec.md#6-user-flows); T1–T4 are the triangles.

### Everyone

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness + `sethuMode` (`live` or `mock`) |
| GET | `/auth/me` | Current user |

### Patient vault (M2)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| POST | `/auth/otp/request` | Send OTP (demo OTP `123456` when `OTP_MOCK=true`) | F0 |
| POST | `/auth/otp/verify` | Verify OTP → token + patient DID (created on first login) | F0 |
| GET | `/vault/credentials` | New prescriptions waiting in the outbox | F1 |
| GET | `/vault/dispenses` | New dispense records (pharmacy, batch numbers, time, hash) | F2 |
| POST | `/vault/credentials/ack` | Confirm stored (`credentialIds`, `dispenseIds`) → backend deletes outbox copies | F1, F2 |
| GET | `/vault/requests` | Requests routed here because a pharmacy scanned this patient's Prescription QR | F2 |
| GET | `/presentation-requests/{id}` | Read a request: verifier, its T2 licence status, requested claims | F2 |
| POST | `/presentation-requests/{id}/respond` | Approve: credential id + claims to disclose | F2 |
| GET | `/recalls?since=` | Recall feed to match against local dispense records | F4 |
| GET | `/credentials/{credentialId}/status` · POST `/reports` | Evidence pack and report a pharmacy | F4 |

### Doctor app (M1)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| POST | `/auth/staff/login` | Email + password → token | F1 |
| POST | `/webauthn/register/options` · `/webauthn/register/verify` | Enrol passkey (once); bound to the doctor's DID | F0b |
| POST | `/prescriptions/drafts` | Step 1: licence + prescriber-list gate, returns `contentHash` and WebAuthn options (challenge = hash) | F1 |
| POST | `/prescriptions` | Step 2: `{draftId, passkeyAssertion}` → hospital issues; returns the Prescription QR | F1 |
| GET | `/prescriptions` | Doctor's own history (drug, status, counts; no patient data) | F1 |
| POST | `/prescriptions/{rxId}/cancel` | Cancel → revocation bit | F1 |
| GET | `/doctors/{doctorDid}` | The doctor's own public profile, shown beside their Doctor Identity QR | F5 |
| GET | `/doctor-checks` | Poll live checks waiting for this doctor (with match code) | F5 |
| POST | `/doctor-checks/{checkId}/respond` | Allow with passkey → backend presents the licence | F5 |
| GET · POST | `/hospital/prescribers` | (hospital_admin) list / add a doctor DID; backend checks its T1 licence first | F0b |
| POST | `/hospital/prescribers/{doctorDid}/remove` | (hospital_admin) doctor left / prescribing withdrawn | F0b |
| GET | `/regulator/alerts` | (hospital_admin) `practitioner_licence_revoked` for listed doctors | F7 |

### Pharmacy app (M3)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| POST | `/auth/staff/login` | Login | F2 |
| GET | `/rx-verify/{token}` | Quick status of a scanned Prescription QR before asking for consent | F6 |
| POST | `/presentation-requests` | `purpose: dispense`, with `rxToken` from a scanned Prescription QR (sent to the patient's vault) or without (returns a request QR) | F2 |
| GET | `/presentation-requests/{id}` | Poll every 1 s until `verified` / `failed` / `expired` | F2 |
| GET | `/doctor-authorisations/{id}` | Doctor's stored passkey signature (shown in "Details") | F2 |
| POST | `/packs/verify` | Check a scanned pack (`context: dispense`) | F2 |
| POST | `/dispenses` | Record dispense, decrement refills, send dispense record; `pharmacistReviewedPrescriber: true` when asked | F2 |
| GET | `/stock/returns` · POST `/stock/return` | Recalled or discontinued stock to send back | F4 |

### Public verify pages (M3)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| GET | `/doctors/{doctorDid}` | Doctor Identity QR page: licence with live status | F5 |
| POST | `/doctor-checks` | "Confirm in person" → live check, returns match code | F5 |
| GET | `/doctor-checks/{checkId}` | Poll result | F5 |
| GET | `/rx-verify/{token}` | Prescription QR page: authenticity, doctor's passkey approval, dispensing status | F6 |
| GET | `/doctor-authorisations/{id}` | Raw approval for independent re-checking | F6 |
| POST | `/packs/verify` | `context: public` + optional geo | F3 |
| GET | `/batches/{batchNo}` | Batch info and status | F3 |
| POST | `/reports` | Report a fake doctor or pack | F3, F5 |

### Regulator + manufacturer view (M5)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| POST · GET | `/practitioner-licences` | (regulator) issue / list doctor licences (T1) | F0b |
| POST | `/practitioner-licences/{credentialId}/revoke` | (regulator) suspend / remove a doctor; hospital alerted, prescribing blocked | F7 |
| POST | `/licences/pharmacies` · GET `/licences` | (regulator) issue / list pharmacy licences (T2) | F0c |
| POST | `/licences/{credentialId}/revoke` | (regulator) suspend / cancel a pharmacy licence | F7 |
| POST | `/batches` | (manufacturer) create batch (T4), Merkle root, pack QRs | F3 |
| POST · GET | `/recalls` | (manufacturer) revoke own batch: `quality_recall` / `formulation_discontinued` + text | F4 |
| GET | `/revocations` | Revocation log (all entries for the regulator) | — |
| GET | `/regulator/alerts` | Clone, report, licence and volume alerts | — |
| GET | `/audit/verify` | Check the audit hash chain | — |

## Error format

All errors: HTTP 4xx/5xx with

```json
{ "error": { "code": "RX_USED_UP", "message": "Prescription has no refills left" } }
```

Codes are listed in `packages/shared/src/errors.ts`. Apps show `message` and switch on `code`.

## Polling, not websockets

To keep the build simple, status changes (presentation results, doctor checks) are polled every
1 second for at most 120 seconds. No websockets or SSE in v1.

## Mock server

Until M4's backend is ready:

```bash
npx @stoplight/prism-cli mock contracts/openapi.yaml --port 4000 --dynamic
```

Prism returns schema-valid fake data, so every app can be built and demoed in isolation.
