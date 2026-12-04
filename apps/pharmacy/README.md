# Pharmacy app — `apps/pharmacy`

**Owner:** P4 (pharmacy + regulator) · **Port:** 5103 · **Demo login:** counter@pharmacyx.demo (licensed), counter@pharmacyy.demo (not licensed)

**Goal:** A licensed pharmacy verifies a doctor's order without seeing the diagnosis, gives only what is left on it, sells only genuine stock from licensed makers, and gives the patient a signed receipt.

## Start

```bash
npm install                                 # once, from the repo root
npm run seed -w @meditrust/backend          # once
npm run dev -w @meditrust/backend           # API on :4000
npm run dev -w @meditrust/pharmacy
```

Built from `@meditrust/ui` ([docs/12](../../docs/12-ui-design-system.md)); calls the backend only through
`api` ([docs/13](../../docs/13-integration.md)); follows [AGENTS.md](../../AGENTS.md).

## Screens and the endpoints they call

| Route | Screen | What it does | API calls |
| --- | --- | --- | --- |
| `/` | Dispense | Scan Order QR → patient shares medicine fields (`dispense`) → checklist → scan packs (genuine, not sold, maker licensed) → dispense → receipt with batch numbers. | `createPresentationRequest`, `getPresentationRequest`, `verifyPack`, `createDispense` |
| `/stock` | Stock | Batches received (one row per shipment) with the maker's licence checked live (check 5), the GST invoice with its live status and a printable copy, and the batch journey. | `listStock`, `getBatchHistory` |
| `/returns` | Returns | Recalled, held or expired stock to send back. | `listStockToReturn`, `returnStock` |
| `/receipts` | Receipts | Receipts this pharmacy issued; **View** and **Print** any one again; revoke / suspend / reinstate. | `listIssuedRecords`, `revokeCredential`, `suspendCredential`, `reinstateCredential` |
| `/counter` | Counter QR | "Trusted by MediTrust" QR; manufacturers scan it before a dispatch (check 6). | `getMyLicence` |
| `/profile` | Profile | Name, organisation, role and DID; sign out. | `getMe` |

The contract is `contracts/openapi.yaml` (v1.0.0). Never call Sethu from an app: the backend holds the key.
