# Regulator view — `apps/regulator` (M5)

**Owner:** Person 5 · **Port:** 5104 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** The regulator (government; a seeded mock in the demo) issues and revokes doctor (T1) and pharmacy (T2) licences; the manufacturer creates and recalls its own batches (T4). Each revokes only what it issued (docs/11).

## Build (in this order)

1. Doctors tab (regulator, labelled "Demo regulator"): issue `PractitionerLicence` to a doctor DID, list, revoke with reason code + text
2. Pharmacies tab (regulator): issue `PharmacyLicence`, list, revoke with reason code + text
3. Batches tab (manufacturer): create batch, download pack QR sheet
4. Recalls tab (manufacturer): revoke own batch (`quality_recall` / `formulation_discontinued`) with text
5. Alerts tab with Leaflet map (clones, reports)

## Endpoints you call (contract: `contracts/openapi.yaml`)

- `POST /api/practitioner-licences · GET /api/practitioner-licences · POST /api/practitioner-licences/{id}/revoke`
- `POST /api/licences/pharmacies · GET /api/licences · POST /api/licences/{id}/revoke`
- `POST /api/batches`
- `POST /api/recalls · GET /api/recalls`
- `GET /api/revocations`
- `GET /api/regulator/alerts`

## Planned dependencies

`react`, `react-router-dom`, `recharts`, `leaflet`, `react-leaflet`, `qrcode`, `@meditrust/shared`, plus Vite, TypeScript, Tailwind.

## Scaffold

```bash
# from the repo root, once
npm create vite@latest apps/regulator -- --template react-ts   # choose "Ignore files and continue"; keep this README and the package name
npm install -w @meditrust/regulator react react-router-dom recharts leaflet react-leaflet qrcode
npm run dev -w @meditrust/regulator     # http://localhost:5104
```

Until the backend is live, run `npm run mock:api` and set `VITE_API_BASE_URL=http://localhost:4000/api`.

## Done when

See the checklist for M5 in `docs/08-team-modules.md`.
