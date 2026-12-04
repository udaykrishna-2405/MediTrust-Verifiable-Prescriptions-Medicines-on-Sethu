# Public verify pages (no app, no login) — `apps/verify-web` (M3)

**Owner:** P3 (patient side) · **Port:** 5105 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** Anyone checks a doctor, a prescription or a medicine with only a phone camera.

## Start

```bash
npm install                        # once, from the repo root
npm run mock:api                   # contract mock on :4000 (until the backend is up)
npm run dev -w @meditrust/verify-web
```

Already scaffolded: `AppShell`, routes in `src/screens/index.ts`, the API client in `src/api.ts`.
Replace each `<Planned>` route with a real screen built from `@meditrust/ui`
([docs/12](../../docs/12-ui-design-system.md)); call the backend only through `api`
([docs/13](../../docs/13-integration.md)); follow [AGENTS.md](../../AGENTS.md).

## Build (in this order)

1. `/d/<payload>` **Doctor Identity** page (T1): licence with live status, "Demo regulator" label, Confirm in person with match code, Report
2. `/r/<payload>` **Prescription** page (T3): issued by, approved by (passkey ✓), prescriber licence now, dispensing status — no drug, diagnosis or patient
3. `/p/<payload>` **pack** page (T4) + Report
4. `/rx#cid=…&k=…` paper prescription viewer (decrypt in browser)
5. Tamil / Hindi / English

## Endpoints you call (contract: `contracts/openapi.yaml`)

- `GET /api/doctors/{doctorDid}` · `POST /api/doctor-checks` · `GET /api/doctor-checks/{checkId}`
- `GET /api/rx-verify/{token}` · `GET /api/doctor-authorisations/{id}`
- `POST /api/packs/verify · GET /api/batches/{batchNo}`
- `POST /api/reports`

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
