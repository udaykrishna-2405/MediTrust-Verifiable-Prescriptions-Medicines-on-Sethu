# 05 · API guide

**Every app talks to one backend through the endpoints below. The machine-readable contract is
[`contracts/openapi.yaml`](../contracts/openapi.yaml); this page explains who calls what and when.**

Base URL: `http://localhost:4000/api` (dev). All bodies are JSON. Auth is a bearer session token
from the login endpoints: `Authorization: Bearer <token>`.

## Roles

| Role | Logs in via | Apps |
| --- | --- | --- |
| `patient` | Phone OTP | vault |
| `doctor` | Email + password, then passkey | doctor |
| `hospital_admin` | Email + password | doctor (billing tab) |
| `pharmacist` | Email + password | pharmacy |
| `insurer` | Email + password | verify-web (claim page) |
| `regulator` | Email + password | regulator |
| `manufacturer` | Email + password | regulator (manufacturer tab) |
| public | none | verify-web |

## Endpoints by caller

### Everyone

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness + `setuMode` (`live` or `mock`) |
| GET | `/auth/me` | Current user |

### Patient vault (M2)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| POST | `/auth/otp/request` | Send OTP (demo OTP `123456` when `OTP_MOCK=true`) | F0 |
| POST | `/auth/otp/verify` | Verify OTP → token + patient DID (created on first login) | F0 |
| GET | `/vault/credentials` | New credentials waiting in the outbox | F1, F2 |
| POST | `/vault/credentials/ack` | Confirm stored → backend deletes outbox copy | F1, F2 |
| GET | `/presentation-requests/{id}` | Read a scanned request: verifier, purpose, requested claims | F2, F3 |
| POST | `/presentation-requests/{id}/respond` | Approve: credential id + claims to disclose | F2, F3 |
| GET | `/recalls?since=` | Recall feed to match against local receipts | F5 |

### Doctor app (M1)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| POST | `/auth/staff/login` | Email + password → token | F1 |
| POST | `/webauthn/register/options` · `/webauthn/register/verify` | Enrol passkey (once) | F1 |
| POST | `/webauthn/authenticate/options` | Challenge for signing | F1 |
| POST | `/prescriptions` | Issue a prescription (one drug per call) with passkey assertion | F1 |
| GET | `/prescriptions` | Doctor's own history (drug, status, counts; no patient data) | F1 |
| POST | `/prescriptions/{rxId}/cancel` | Cancel → revocation bit | F1 |
| POST | `/bills` | Hospital bill to a patient (hospital_admin) | T5 |
| POST | `/doctor-sessions` | New 30-second session for the live QR | F6 |
| GET | `/doctor-sessions/{sessionId}` | Pending patient checks to allow | F6 |
| POST | `/doctor-checks/{checkId}/respond` | Allow → backend presents licence | F6 |

### Pharmacy app (M3)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| POST | `/auth/staff/login` | Login | F2 |
| POST | `/presentation-requests` | New request (`purpose: dispense`) → QR string | F2 |
| GET | `/presentation-requests/{id}` | Poll every 1 s until `verified` / `failed` / `expired` | F2 |
| POST | `/packs/verify` | Check a scanned pack (`context: dispense`) | F2 |
| POST | `/dispenses` | Record dispense, decrement refills, issue receipt | F2 |
| POST | `/stock/receive` | Record stock bought from a distributor | Regulator |

### Public verify pages (M3)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| POST | `/packs/verify` | `context: public` + optional geo | F4 |
| GET | `/batches/{batchNo}` | Batch info and status | F4 |
| POST | `/doctor-checks` | Start a check from a scanned doctor QR | F6 |
| GET | `/doctor-checks/{checkId}` | Poll result | F6 |
| POST | `/reports` | Report a fake doctor or pack | F4, F6 |
| POST | `/presentation-requests` | (insurer token) claim request: `claim-insurer` / `claim-employer` / `claim-gst` | F3 |

### Regulator view (M5)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| POST | `/licences/pharmacies` | Government issues `PharmacyLicence` | T2 |
| GET | `/licences` | Pharmacy licences with status | T2 |
| POST | `/licences/{credentialId}/revoke` | Government revokes a pharmacy licence (reason code + text) | T2 |
| POST | `/banned-formulations` · GET | Regulator's banned-formulation list (all manufacturers) | F5 |
| GET | `/regulator/reviews` · POST `/regulator/reviews/{id}` | Review queue for manufacturer and patient reports | F7, F8 |
| POST | `/batches` | (manufacturer) create batch, Merkle root, pack QRs | T4 |
| POST | `/recalls` | (manufacturer) revoke own batch: `quality_recall` / `formulation_discontinued` + text | F5 |
| POST | `/stockists` · GET | (manufacturer) authorise a licensed pharmacy | T3 |
| POST | `/stockists/{credentialId}/revoke` | (manufacturer) revoke own stockist credential; regulator alerted | F7 |
| GET | `/revocations` | Revocation log (all entries for regulator) | — |
| GET | `/regulator/alerts` | Clone, report, volume, stock-mismatch alerts | Regulator |
| GET | `/regulator/stock-vs-sales` | Received vs verified sold per pharmacy and batch | Regulator |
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
