# Pharmacy counter app — `apps/pharmacy` (M3)

**Owner:** P4 (pharmacy + medicine) · **Port:** 5103 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** A pharmacist verifies and dispenses in under 10 seconds.

## Start

```bash
npm install                        # once, from the repo root
npm run mock:api                   # contract mock on :4000 (until the backend is up)
npm run dev -w @meditrust/pharmacy
```

Already scaffolded: `AppShell`, routes in `src/screens/index.ts`, the API client in `src/api.ts`.
Replace each `<Planned>` route with a real screen built from `@meditrust/ui`
([docs/12](../../docs/12-ui-design-system.md)); call the backend only through `api`
([docs/13](../../docs/13-integration.md)); follow [AGENTS.md](../../AGENTS.md).

## Build (in this order)

1. Staff login
2. New sale: scan the patient's Prescription QR (`mt:rx` → request goes to their vault) or show a request QR + 120 s countdown; poll
3. Result panel with every check, incl. doctor passkey and prescriber licence; amber review banner when the prescriber's licence became inactive
4. Pack scan + status list (recalled, expired, clone, already sold)
5. Dispense with line items → dispense record to the patient's vault
6. Digital H1 register (session view)
7. Return-to-manufacturer list (recalled, discontinued, expired stock)

## Endpoints you call (contract: `contracts/openapi.yaml`)

- `POST /api/auth/staff/login`
- `GET /api/rx-verify/{token}` · `GET /api/doctor-authorisations/{id}`
- `POST /api/presentation-requests` (with `rxToken` when scanned) · `GET /api/presentation-requests/{id}`
- `POST /api/packs/verify`
- `POST /api/dispenses`
- `GET /api/stock/returns · POST /api/stock/return`

## Planned dependencies

`react`, `react-router-dom`, `qrcode.react`, `html5-qrcode`, `@meditrust/shared`, plus Vite, TypeScript, Tailwind.

## Scaffold

```bash
# from the repo root, once
npm create vite@latest apps/pharmacy -- --template react-ts   # choose "Ignore files and continue"; keep this README and the package name
npm install -w @meditrust/pharmacy react react-router-dom qrcode.react html5-qrcode
npm run dev -w @meditrust/pharmacy     # http://localhost:5103
```

Until the backend is live, run `npm run mock:api` and set `VITE_API_BASE_URL=http://localhost:4000/api`.

## Done when

See the checklist for M3 in `docs/08-team-modules.md`.
