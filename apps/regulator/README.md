# Regulator view — `apps/regulator` (M5)

**Owner:** Person 5 · **Port:** 5104 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** The regulator (government; a seeded mock in the demo) controls practitioner and pharmacy licences, bans and reviews; the manufacturer controls its own batches and stockists. Each revokes only what it issued (docs/11).

## Build (in this order)

0. Doctors tab (regulator, labelled "Demo regulator"): issue `PractitionerLicence` to a doctor DID, list, revoke with reason code + text
1. Licences tab (regulator): issue pharmacy licences, list, revoke with reason code + text
2. Bans tab (regulator): banned-formulation list
3. Review queue (regulator): manufacturer and patient reports, evidence validity, Actioned / Dismissed
4. Batches tab (manufacturer): create batch, download pack QR sheet
5. Recalls tab (manufacturer): revoke own batch (`quality_recall` / `formulation_discontinued`) with text
6. Stockists tab (manufacturer): authorise a licensed pharmacy, list, revoke with reason, report to regulator
7. Alerts tab with Leaflet map; stock vs sales tab

## Endpoints you call (contract: `contracts/openapi.yaml`)

- `POST /api/practitioner-licences · GET /api/practitioner-licences · POST /api/practitioner-licences/{id}/revoke`
- `POST /api/licences/pharmacies · GET /api/licences · POST /api/licences/{id}/revoke`
- `POST /api/banned-formulations · GET /api/banned-formulations`
- `GET /api/regulator/reviews · POST /api/regulator/reviews/{id}`
- `POST /api/stockists · GET /api/stockists · POST /api/stockists/{id}/revoke`
- `GET /api/revocations`
- `POST /api/batches`
- `POST /api/recalls`
- `GET /api/regulator/alerts · /stock-vs-sales`
- `GET /api/audit/verify`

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
