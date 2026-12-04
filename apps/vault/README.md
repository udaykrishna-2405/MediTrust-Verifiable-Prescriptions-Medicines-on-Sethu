# Patient vault — `apps/vault`

**Owner:** P3 (patient side) · **Port:** 5102 · **Demo login:** asha@demo.meditrust, ravi@demo.meditrust, or sign up

**Goal:** The patient holds their health ID, orders, lab reports and receipts on their phone and shares only what each verifier needs, after seeing who is asking and whether their licence is live.

## Start

```bash
npm install                                 # once, from the repo root
npm run seed -w @meditrust/backend          # once
npm run dev -w @meditrust/backend           # API on :4000
npm run dev -w @meditrust/vault
```

Built from `@meditrust/ui` ([docs/12](../../docs/12-ui-design-system.md)); calls the backend only through
`api` ([docs/13](../../docs/13-integration.md)); follows [AGENTS.md](../../AGENTS.md).

## Screens and the endpoints they call

| Route | Screen | What it does | API calls |
| --- | --- | --- | --- |
| `/` | Wallet | Health ID card with the My ID QR; orders, reports, receipts grouped, with live status; refreshes every 5 s, so a new prescription appears without reloading. | `getVaultCredentials`, `ackVaultCredentials` |
| `/credential/:id` | Credential | All claims, proof, Order QR to show at the counter, lab PDF decrypted in the browser after the sha256 check. | `getVaultCredentials`, `getFile` |
| `/scan` | Scan | One scanner: request → consent; counter → licence (check 10); Doctor QR → profile; pack → genuine?; order → valid? | `checkLicence`, `getDoctorProfile`, `verifyPack`, `verifyOrderQr` |
| `/inbox` | Requests | Requests waiting for this patient (polls). | `getVaultRequests` |
| `/share/:requestId` | Consent | Verifier name + licence badge (refuses if inactive), credential choice, fields shared vs hidden, approve. | `getPresentationRequest`, `respondPresentationRequest` |
| `/alerts` | Alerts | Recalls matched to batch numbers on receipts, cancelled orders. | `getVaultAlerts` |
| `/profile` | Profile | Name, organisation, role and DID; sign out. | `getMe` |

The contract is `contracts/openapi.yaml` (v1.0.0). Never call Sethu from an app: the backend holds the key.
