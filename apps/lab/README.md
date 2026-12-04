# Lab app — `apps/lab` (M6)

**Owner:** P2 (doctor + lab + regulator apps) · **Port:** 5106 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** A licensed lab accepts a doctor's test order from the patient's vault, runs it, and issues a signed test report (T3) back to the patient.

## Start

```bash
npm install                        # once, from the repo root
npm run mock:api                   # contract mock on :4000 (until the backend is up)
npm run dev -w @meditrust/lab
```

Already scaffolded: `AppShell`, routes in `src/screens/index.ts`, the API client in `src/api.ts`.
Replace each `<Planned>` route with a real screen built from `@meditrust/ui`
([docs/12](../../docs/12-ui-design-system.md)); call the backend only through `api`
([docs/13](../../docs/13-integration.md)); follow [AGENTS.md](../../AGENTS.md).

## Screens and the endpoints they call

| Route | Screen | What it does | API calls |
| --- | --- | --- | --- |
| `/` | Test orders | Scan the patient's Order QR (or show a request QR) → patient shares tests only (purpose run-test) → verified checklist. | `createPresentationRequest`, `getPresentationRequest`, `getMyLicence` |
| `/report` | Issue report | Enter result summary, attach PDF (encrypted off-chain), bill amount → issue test_report to the patient; the order closes. | `createTestReport` |
| `/issued` | Issued reports | Reports this lab issued; withdraw a wrong result (revoke) or put one under review (suspend / reinstate). | `revokeCredential`, `suspendCredential`, `reinstateCredential`, `getCredentialStatus` |

The contract is `contracts/openapi.yaml` (v0.5). Never call Sethu from an app: the backend holds the key.
