# Patient vault (PWA) — `apps/vault` (M2)

**Owner:** P3 (patient side) · **Port:** 5102 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** The patient holds prescriptions on their phone, shares them only with licensed pharmacies and never the diagnosis, and is warned about recalls.

## Start

```bash
npm install                        # once, from the repo root
npm run mock:api                   # contract mock on :4000 (until the backend is up)
npm run dev -w @meditrust/vault
```

Already scaffolded: `AppShell`, routes in `src/screens/index.ts`, the API client in `src/api.ts`.
Replace each `<Planned>` route with a real screen built from `@meditrust/ui`
([docs/12](../../docs/12-ui-design-system.md)); call the backend only through `api`
([docs/13](../../docs/13-integration.md)); follow [AGENTS.md](../../AGENTS.md).

## Build (in this order)

1. Phone OTP onboarding + profile
2. My ID QR (`mt:pat`)
3. Inbox sync + ack (prescriptions and dispense records), IndexedDB stores (docs/06 §3)
4. Prescription cards with the Prescription QR, "Approved by Dr. A · issued by City Hospital", PDF decrypt
5. Share: request from the inbox (pharmacist scanned the Prescription QR) or scan `mt:req` → pharmacy licence check → consent screen (diagnosis hidden) → respond
6. My medicines (dispense records with batch and pharmacy)
7. Recall matching + full-screen alert with reason and voice
8. Evidence pack export + Report pharmacy
9. Tamil / Hindi / English

## Endpoints you call (contract: `contracts/openapi.yaml`)

- `POST /api/auth/otp/request · /verify`
- `GET /api/vault/credentials · GET /api/vault/dispenses · POST /api/vault/credentials/ack`
- `GET /api/vault/requests` · `GET /api/presentation-requests/{id}`
- `POST /api/presentation-requests/{id}/respond`
- `GET /api/recalls`
- `GET /api/credentials/{credentialId}/status · POST /api/reports`

## Planned dependencies

`react`, `react-router-dom`, `idb`, `html5-qrcode`, `qrcode.react`, `react-i18next`, `vite-plugin-pwa`, `@meditrust/shared`, plus Vite, TypeScript, Tailwind.

## Scaffold

```bash
# from the repo root, once
npm create vite@latest apps/vault -- --template react-ts   # choose "Ignore files and continue"; keep this README and the package name
npm install -w @meditrust/vault react react-router-dom idb html5-qrcode qrcode.react react-i18next vite-plugin-pwa
npm run dev -w @meditrust/vault     # http://localhost:5102
```

Until the backend is live, run `npm run mock:api` and set `VITE_API_BASE_URL=http://localhost:4000/api`.

## Done when

See the checklist for M2 in `docs/08-team-modules.md`.
