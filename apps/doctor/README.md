# Doctor and hospital app — `apps/doctor` (M1)

**Owner:** Person 1 · **Port:** 5101 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** A doctor issues a signed prescription in under 30 seconds and can prove they are real to a patient.

## Build (in this order)

1. Staff login + passkey enrolment
2. New prescription (scan patient `mt:pat` QR, drug template, Sign with passkey)
3. Prescription history + cancel
4. Live doctor QR (F6, presents the hospital-issued affiliation) with Allow prompt
5. Hospital billing tab (`hospital_admin`) + bill revoke
6. Doctors tab (`hospital_admin`): issue and revoke `DoctorAffiliation` with reasons

## Endpoints you call (contract: `contracts/openapi.yaml`)

- `POST /api/auth/staff/login`
- `POST /api/webauthn/register/options · /verify`
- `POST /api/webauthn/authenticate/options`
- `POST /api/prescriptions · GET /api/prescriptions`
- `POST /api/prescriptions/{rxId}/cancel`
- `POST /api/bills · POST /api/bills/{billNo}/revoke`
- `POST /api/affiliations · GET /api/affiliations · POST /api/affiliations/{credentialId}/revoke`
- `POST /api/doctor-sessions · GET /api/doctor-sessions/{id}`
- `POST /api/doctor-checks/{checkId}/respond`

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
