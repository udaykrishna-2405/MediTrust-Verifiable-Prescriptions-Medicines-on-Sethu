# Doctor and hospital app — `apps/doctor` (M1)

**Owner:** P2 (issuer apps) · **Port:** 5101 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** A doctor approves a prescription with their own passkey in under 30 seconds (City Hospital issues it, T3) and proves their licence (T1) with a permanent Doctor Identity QR.

## Start

```bash
npm install                        # once, from the repo root
npm run mock:api                   # contract mock on :4000 (until the backend is up)
npm run dev -w @meditrust/doctor
```

Already scaffolded: `AppShell`, routes in `src/screens/index.ts`, the API client in `src/api.ts`.
Replace each `<Planned>` route with a real screen built from `@meditrust/ui`
([docs/12](../../docs/12-ui-design-system.md)); call the backend only through `api`
([docs/13](../../docs/13-integration.md)); follow [AGENTS.md](../../AGENTS.md).

## Build (in this order)

1. Staff login + passkey enrolment (bound to the doctor's own DID); show DID and licence status ("Demo regulator")
2. New prescription: scan patient `mt:pat` QR, drug template → **Review** (`/prescriptions/drafts`, summary + short content hash) → **Approve** with passkey (`/prescriptions`)
3. Success screen with the **Prescription QR** + printable sheet (Prescription QR + paper-fallback QR)
4. Prescription history + cancel
5. **My Doctor Identity QR** (permanent, built locally from the DID) + badge print; live check prompt with match code → passkey → respond
6. Prescribers tab (`hospital_admin`): add a doctor DID (backend checks the licence first), list, remove; licence alerts

## Endpoints you call (contract: `contracts/openapi.yaml`)

- `POST /api/auth/staff/login`
- `POST /api/webauthn/register/options · /verify`
- `POST /api/prescriptions/drafts` (step 1) · `POST /api/prescriptions` (step 2, passkey) · `GET /api/prescriptions`
- `POST /api/prescriptions/{rxId}/cancel`
- `GET /api/doctors/{doctorDid}` (own public profile)
- `GET /api/doctor-checks` · `POST /api/doctor-checks/{checkId}/respond`
- `GET · POST /api/hospital/prescribers` · `POST /api/hospital/prescribers/{doctorDid}/remove`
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
