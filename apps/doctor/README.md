# Doctor and hospital app — `apps/doctor` (M1)

**Owner:** Person 1 · **Port:** 5101 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** A doctor authorises a prescription with their own passkey in under 30 seconds (the hospital issues it) and proves their licence with a permanent Doctor Identity QR.

## Build (in this order)

1. Staff login + passkey enrolment (bound to the doctor's own DID); show DID and licence status ("Demo regulator")
2. New prescription: scan patient `mt:pat` QR, drug template → **Review** (`/prescriptions/drafts`, shows summary + short content hash) → **Authorise** with passkey (`/prescriptions`)
3. Success screen with the unique **Prescription Verification QR** + printable sheet (Prescription QR + paper-fallback QR)
4. Prescription history + cancel
5. **My Doctor Identity QR** (permanent, built locally from the DID) + badge / clinic-door print; live check prompt with match code → passkey → respond
6. Hospital billing tab (`hospital_admin`) + bill revoke
7. Doctors tab (`hospital_admin`): affiliate a doctor DID (backend verifies its `PractitionerLicence` first), revoke with reasons, licence alerts

## Endpoints you call (contract: `contracts/openapi.yaml`)

- `POST /api/auth/staff/login`
- `POST /api/webauthn/register/options · /verify`
- `POST /api/prescriptions/drafts` (step 1) · `POST /api/prescriptions` (step 2, passkey) · `GET /api/prescriptions`
- `POST /api/prescriptions/{rxId}/cancel`
- `POST /api/bills · POST /api/bills/{billNo}/revoke`
- `POST /api/affiliations · GET /api/affiliations · POST /api/affiliations/{credentialId}/revoke`
- `GET /api/doctors/{doctorDid}` (own public profile)
- `GET /api/doctor-checks` (pending live checks) · `POST /api/doctor-checks/{checkId}/respond`
- `GET /api/regulator/alerts` (hospital_admin: `practitioner_licence_revoked`)

## Planned dependencies

`react`, `react-router-dom`, `@simplewebauthn/browser`, `qrcode.react`, `html5-qrcode`, `@meditrust/shared`, plus Vite, TypeScript, Tailwind.

## Scaffold

```bash
# from the repo root, once
npm create vite@latest apps/doctor -- --template react-ts   # choose "Ignore files and continue"; keep this README and the package name
npm install -w @meditrust/doctor react react-router-dom @simplewebauthn/browser qrcode.react html5-qrcode
npm run dev -w @meditrust/doctor     # http://localhost:5101
```

Until the backend is live, run `npm run mock:api` and set `VITE_API_BASE_URL=http://localhost:4000/api`.

## Done when

See the checklist for M1 in `docs/08-team-modules.md`.
