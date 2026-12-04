# Vault app — `apps/vault` (M2)

**Owner:** P3 (vault + verify-web) · **Port:** 5102 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** A patient keeps orders, reports and receipts on their phone and shares only what each verifier needs, with one tap.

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

## Screens and the endpoints they call

| Route | Screen | What it does | API calls |
| --- | --- | --- | --- |
| `/` | Wallet | Credentials grouped: Doctor orders, Lab reports, Receipts; live status (active / suspended / revoked). Patient mt:pat QR. | `getVaultCredentials`, `ackVaultCredentials`, `getMe` |
| `/scan` | Scan | Scan a verifier's mt:req QR. | `getPresentationRequest` |
| `/inbox` | Requests | Requests sent after a pharmacy, lab or doctor scanned my Order QR. | `getVaultRequests` |
| `/share/:requestId` | Share | Consent screen: who is asking (licence status), purpose, exactly which fields leave the phone (diagnosis never). Approve. | `getPresentationRequest`, `respondPresentationRequest` |
| `/alerts` | Alerts | Recall alerts: a batch on one of my receipts was recalled or held — what to do. | `getVaultAlerts` |
| `/login` | Sign in | Phone OTP; first login creates my Sethu DID. | `requestOtp`, `verifyOtp` |

The contract is `contracts/openapi.yaml` (v0.5). Never call Sethu from an app: the backend holds the key.
