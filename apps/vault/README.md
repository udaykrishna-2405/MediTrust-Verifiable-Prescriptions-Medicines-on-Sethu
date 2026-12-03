# Patient vault (PWA) — `apps/vault` (M2)

**Owner:** Person 2 · **Port:** 5102 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** The patient holds everything on their phone, shares only what each verifier needs, and is warned about recalls.

## Build (in this order)

1. Phone OTP onboarding + profile
2. My ID QR (`mt:pat`)
3. Inbox sync + ack, IndexedDB stores (docs/06 §3)
4. Wallet cards (prescriptions, bills, receipts) + PDF decrypt; prescription card shows its Prescription Verification QR and "Authorised by Dr. A · issued by City Hospital"
5. Scan `mt:req`, or pick up a request from the inbox (pharmacist scanned the Prescription QR) → consent screen → respond
6. Medicine origin view
7. Recall and ban matching + full-screen alert with reason and voice
8. Evidence pack export + Report pharmacy
8. Tamil / Hindi / English

## Endpoints you call (contract: `contracts/openapi.yaml`)

- `POST /api/auth/otp/request · /verify`
- `GET /api/vault/credentials · POST /api/vault/credentials/ack`
- `GET /api/vault/requests` · `GET /api/presentation-requests/{id}`
- `POST /api/presentation-requests/{id}/respond`
- `GET /api/recalls · GET /api/banned-formulations`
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
