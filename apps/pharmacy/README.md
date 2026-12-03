# Pharmacy counter app — `apps/pharmacy` (M3)

**Owner:** Person 3 · **Port:** 5103 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** A pharmacist verifies and dispenses in under 10 seconds.

## Build (in this order)

1. Staff login
2. New sale: scan the patient's Prescription QR (`mt:rx` → request goes to their vault) or show a request QR + 120 s countdown; poll
3. Result panel with every check, incl. doctor passkey, DID proof, prescriber licence; amber review banner when the prescriber's licence became inactive
4. Pack scan + status list
5. Dispense with line items → receipt
6. Digital H1 register (session view)
7. Stock in
8. Return-to-manufacturer list (recalled, banned, unauthorised stock)
9. Authorisations panel (licence + stockist credentials)

## Endpoints you call (contract: `contracts/openapi.yaml`)

- `POST /api/auth/staff/login`
- `GET /api/rx-verify/{token}` · `GET /api/doctor-authorisations/{id}`
- `POST /api/presentation-requests` (with `rxToken` when scanned) · `GET /api/presentation-requests/{id}`
- `POST /api/packs/verify`
- `POST /api/dispenses`
- `POST /api/stock/receive · GET /api/stock/returns · POST /api/stock/return`
- `GET /api/stockists`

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
