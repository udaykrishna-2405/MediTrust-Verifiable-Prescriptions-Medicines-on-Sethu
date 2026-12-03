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
| GET | `/vault/requests` | Requests routed here because a pharmacy scanned this patient's Prescription QR | F2 |
| GET | `/presentation-requests/{id}` | Read a scanned request: verifier, purpose, requested claims | F2, F3 |
| POST | `/presentation-requests/{id}/respond` | Approve: credential id + claims to disclose | F2, F3 |
| GET | `/recalls?since=` | Recall feed to match against local receipts | F5 |

### Doctor app (M1)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| POST | `/auth/staff/login` | Email + password → token | F1 |
| POST | `/webauthn/register/options` · `/webauthn/register/verify` | Enrol passkey (once); bound to the doctor's DID | F0b |
| POST | `/prescriptions/drafts` | Step 1: licence + affiliation gate, returns `contentHash` and WebAuthn options (challenge = hash) | F1 |
| POST | `/prescriptions` | Step 2: `{draftId, passkeyAssertion}` → DID proof → hospital issues; returns the Prescription QR | F1 |
| GET | `/doctors/{doctorDid}` | The doctor's own public profile, to show beside their permanent Doctor Identity QR | F6 |
| GET | `/prescriptions` | Doctor's own history (drug, status, counts; no patient data) | F1 |
| POST | `/prescriptions/{rxId}/cancel` | Cancel → revocation bit | F1 |
| POST | `/bills` | Hospital bill to a patient (hospital_admin) | T5 |
| GET | `/doctor-checks` | Poll live checks waiting for this doctor (with match code) | F6 |
| POST | `/doctor-checks/{checkId}/respond` | Allow with passkey → backend presents licence + affiliation | F6 |
| POST | `/affiliations` · GET | (hospital_admin) affiliate a doctor DID; backend first verifies its `PractitionerLicence` | T6 |
| POST | `/affiliations/{credentialId}/revoke` | (hospital_admin) doctor left / prescribing withdrawn | T6 |

### Pharmacy app (M3)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| POST | `/auth/staff/login` | Login | F2 |
| POST | `/presentation-requests` | New request (`purpose: dispense`) → QR string; or with `rxToken` from a scanned Prescription QR → sent to the patient's vault | F2 |
| GET | `/rx-verify/{token}` | Quick status of a scanned Prescription QR before asking for consent | F9 |
| GET | `/doctor-authorisations/{id}` | Doctor's stored passkey assertion + DID proof (shown in "Details") | F2 |
| GET | `/presentation-requests/{id}` | Poll every 1 s until `verified` / `failed` / `expired` | F2 |
| POST | `/packs/verify` | Check a scanned pack (`context: dispense`) | F2 |
| POST | `/dispenses` | Record dispense, decrement refills, issue receipt; send `pharmacistReviewedPrescriber: true` when the result asked for review | F2 |
| POST | `/stock/receive` | Record stock bought from a distributor | Regulator |

### Public verify pages (M3)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| POST | `/packs/verify` | `context: public` + optional geo | F4 |
| GET | `/batches/{batchNo}` | Batch info and status | F4 |
| GET | `/doctors/{doctorDid}` | Doctor Identity QR page: licence + affiliations with live status | F6 |
| POST | `/doctor-checks` | "Confirm in person" → live check, returns match code | F6 |
| GET | `/doctor-checks/{checkId}` | Poll result | F6 |
| GET | `/rx-verify/{token}` | Prescription QR page: authenticity, doctor authorisation, dispensing status | F9 |
| GET | `/doctor-authorisations/{id}` | Raw authorisation for independent re-checking | F9 |
| POST | `/reports` | Report a fake doctor or pack | F4, F6 |
| POST | `/presentation-requests` | (insurer token) claim request: `claim-insurer` / `claim-employer` / `claim-gst` | F3 |

### Regulator view (M5)

| Method | Path | Purpose | Flow |
| --- | --- | --- | --- |
| POST | `/practitioner-licences` · GET | Regulator (demo: mock) issues `PractitionerLicence` to a doctor DID | T7 |
| POST | `/practitioner-licences/{credentialId}/revoke` | Suspend / remove a doctor; hospitals alerted, signing blocked | T7 |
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
| GET | `/regulator/alerts` | Clone, report, licence, volume, stock-mismatch alerts | Regulator |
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
