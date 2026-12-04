# Regulator + manufacturer app — `apps/regulator`

**Owner:** P4 (pharmacy + regulator) · **Port:** 5104 · **Demo login:** regulator@demo.meditrust, qa@pharmaco.demo (manufacturer)

**Goal:** The demo regulator licenses doctors, labs, pharmacies and manufacturers (T1) and suspends or revokes them. The manufacturer creates batches, checks the pharmacy's licence, ships with a batch credential and an invoice, and recalls (T4, T3).

## Start

```bash
npm install                                 # once, from the repo root
npm run seed -w @meditrust/backend          # once
npm run dev -w @meditrust/backend           # API on :4000
npm run dev -w @meditrust/regulator
```

Built from `@meditrust/ui` ([docs/12](../../docs/12-ui-design-system.md)); calls the backend only through
`api` ([docs/13](../../docs/13-integration.md)); follows [AGENTS.md](../../AGENTS.md).

## Screens and the endpoints they call

| Route | Screen | What it does | API calls |
| --- | --- | --- | --- |
| `/ (regulator)` | Licences | Issue a licence (scan the Doctor QR or counter QR, or paste the DID; register photo for doctors); suspend / reinstate / revoke with reasons. | `listLicences`, `issueLicence`, `suspendCredential`, `reinstateCredential`, `revokeCredential` |
| `/alerts (regulator)` | Alerts and audit | Clone alerts and public reports, status-change log, audit chain check. | `listAlerts`, `listRevocations`, `verifyAuditChain` |
| `/ (manufacturer)` | Batches | Create batch (Sethu asset + Merkle root) → printable pack QR labels; dispatch: scan counter QR → licence check → quantity + unit price → asset transfer + batch credential + invoice; history. | `listBatches`, `createBatch`, `checkLicence`, `dispatchBatch`, `getBatchHistory` |
| `/recalls (manufacturer)` | Recalls | Hold, release or recall a batch; shows pharmacies and patients reached. | `createRecall`, `listRecalls`, `listBatches` |
| `/invoices (manufacturer)` | Invoices | Invoices issued to pharmacies; cancel or suspend. | `listIssuedRecords`, `revokeCredential`, `suspendCredential`, `reinstateCredential` |
| `/profile` | Profile | Name, role, DID, passkey status; set up or add a passkey. | `getMe`, `startPasskeySetup`, `addPasskey` |

The contract is `contracts/openapi.yaml` (v1.0.0). Never call Sethu from an app: the backend holds the key.
