# Lab app — `apps/lab`

**Owner:** P2 (doctor + lab) · **Port:** 5106 · **Demo login:** desk@apexdiag.demo

**Goal:** A licensed lab accepts a test order from the patient's vault, runs it, and issues a signed, encrypted test report (T3) back to the patient.

## Start

```bash
npm install                                 # once, from the repo root
npm run seed -w @meditrust/backend          # once
npm run dev -w @meditrust/backend           # API on :4000
npm run dev -w @meditrust/lab
```

Built from `@meditrust/ui` ([docs/12](../../docs/12-ui-design-system.md)); calls the backend only through
`api` ([docs/13](../../docs/13-integration.md)); follows [AGENTS.md](../../AGENTS.md).

## Screens and the endpoints they call

| Route | Screen | What it does | API calls |
| --- | --- | --- | --- |
| `/` | Test orders | Scan Order QR → patient shares tests only (`run-test`) → checklist → result summary + PDF (encrypted, sha256 signed) + bill → report to the patient. | `createPresentationRequest`, `getPresentationRequest`, `createTestReport` |
| `/issued` | Issued | Reports this lab issued; **View** any one again (results, bill, the report PDF) and **Print** the bill; withdraw (revoke) or put under review (suspend / reinstate). | `listIssuedRecords`, `revokeCredential`, `suspendCredential`, `reinstateCredential` |
| `/counter` | Counter QR | "Trusted by MediTrust" QR for the reception desk (check 10). | `getMyLicence` |
| `/profile` | Profile | Name, organisation, role and DID; sign out. | `getMe` |

The contract is `contracts/openapi.yaml` (v1.0.0). Never call Sethu from an app: the backend holds the key.
