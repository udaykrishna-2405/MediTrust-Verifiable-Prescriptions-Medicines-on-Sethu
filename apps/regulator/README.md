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
| `/ (regulator)` | Licences | **Add licence** — Single (scan the Doctor QR or counter QR, or paste the DID; register photo for doctors) or **Bulk (Excel)**: download the template, upload up to 500 rows, every row validated before sending, added one by one with a live result per row; suspend / reinstate / revoke with reasons. | `listLicences`, `issueLicence`, `suspendCredential`, `reinstateCredential`, `revokeCredential` |
| `/alerts (regulator)` | Alerts and audit | Clone alerts, public reports, licence suspended / revoked / **reinstated** alerts, status-change log, audit chain check. | `listAlerts`, `listRevocations`, `verifyAuditChain` |
| `/ (manufacturer)` | Batches | Create batch (Sethu asset + Merkle root) → printable pack QR labels; dispatch (repeat shipments to the same pharmacy allowed, up to the packs left): scan counter QR → licence check → quantity + unit price → asset transfer + batch credential + invoice; history. | `listBatches`, `createBatch`, `checkLicence`, `dispatchBatch`, `getBatchHistory` |
| `/recalls (manufacturer)` | Recalls | Hold, release or recall a batch; shows pharmacies and patients reached. | `createRecall`, `listRecalls`, `listBatches` |
| `/invoices (manufacturer)` | Invoices | Invoices issued to pharmacies; **Print** (A4 GST tax invoice, save as PDF); withdraw or put on hold. | `listIssuedRecords`, `revokeCredential`, `suspendCredential`, `reinstateCredential` |
| `/profile` | Profile | Name, organisation, role and DID; sign out. | `getMe` |

The contract is `contracts/openapi.yaml` (v1.0.0). Never call Sethu from an app: the backend holds the key.
