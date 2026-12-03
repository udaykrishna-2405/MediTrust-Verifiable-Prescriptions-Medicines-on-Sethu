# Public verify pages (no app, no login) — `apps/verify-web` (M3)

**Owner:** Person 3 · **Port:** 5105 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** Anyone checks a medicine, a doctor or a prescription with only a phone camera; insurers verify bill claims.

## Build (in this order)

1. `/p/<payload>` pack result page + Report
2. `/d/<payload>` **Doctor Identity** page (permanent QR): licence + affiliations, live status, "Demo regulator" label, Confirm in person with match code, Report
2b. `/r/<payload>` **Prescription** page: authentic, authorised by (passkey ✓, DID proof ✓), prescriber licence now, dispensing status — no drug, diagnosis or patient
3. `/claim` insurer/employer/GST request QR + result
4. `/rx#cid=…&k=…` paper prescription viewer (decrypt in browser)
5. Tamil / Hindi / English

## Endpoints you call (contract: `contracts/openapi.yaml`)

- `POST /api/packs/verify · GET /api/batches/{batchNo}`
- `GET /api/doctors/{doctorDid}` · `POST /api/doctor-checks` · `GET /api/doctor-checks/{checkId}`
- `GET /api/rx-verify/{token}` · `GET /api/doctor-authorisations/{id}`
- `POST /api/reports`
- `POST /api/presentation-requests (insurer token) · GET /api/presentation-requests/{id}`

## Planned dependencies

`react`, `react-router-dom`, `qrcode.react`, `react-i18next`, `@meditrust/shared`, plus Vite, TypeScript, Tailwind.

## Scaffold

```bash
# from the repo root, once
npm create vite@latest apps/verify-web -- --template react-ts   # choose "Ignore files and continue"; keep this README and the package name
npm install -w @meditrust/verify-web react react-router-dom qrcode.react react-i18next
npm run dev -w @meditrust/verify-web     # http://localhost:5105
```

Until the backend is live, run `npm run mock:api` and set `VITE_API_BASE_URL=http://localhost:4000/api`.

## Done when

See the checklist for M3 in `docs/08-team-modules.md`.
