# Regulator view — `apps/regulator` (M5)

**Owner:** Person 5 · **Port:** 5104 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** The regulator drives licences, suspensions and recalls, and sees alerts and stock gaps.

## Build (in this order)

1. Licences tab: issue doctor/pharmacy, list, suspend
2. Batches tab (manufacturer): create batch, download pack QR sheet
3. Recalls tab
4. Alerts tab with Leaflet map
5. Stock vs sales tab

## Endpoints you call (contract: `contracts/openapi.yaml`)

- `POST /api/licences/doctors · /pharmacies · GET /api/licences · POST /api/licences/{id}/suspend`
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
