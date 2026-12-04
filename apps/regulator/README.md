# Regulator app — `apps/regulator` (M5)

**Owner:** P2 (doctor + lab + regulator apps) · **Port:** 5104 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** The government (demo regulator) licenses doctors, labs, pharmacies and manufacturers (T1) and can suspend or revoke them; the manufacturer tab creates and ships batches (T4).

## Start

```bash
npm install                        # once, from the repo root
npm run mock:api                   # contract mock on :4000 (until the backend is up)
npm run dev -w @meditrust/regulator
```

Already scaffolded: `AppShell`, routes in `src/screens/index.ts`, the API client in `src/api.ts`.
Replace each `<Planned>` route with a real screen built from `@meditrust/ui`
([docs/12](../../docs/12-ui-design-system.md)); call the backend only through `api`
([docs/13](../../docs/13-integration.md)); follow [AGENTS.md](../../AGENTS.md).

## Screens and the endpoints they call

| Route | Screen | What it does | API calls |
| --- | --- | --- | --- |
| `/` | Licences | T1: issue a licence to a doctor, lab, pharmacy or manufacturer DID; list; suspend / reinstate / revoke with reason (Demo regulator). | `listLicences`, `issueLicence`, `suspendCredential`, `reinstateCredential`, `revokeCredential` |
| `/batches` | Batches (manufacturer) | T4: create batch → Merkle root + Sethu asset; download pack QR sheet; dispatch to a licensed pharmacy (asset transfer + batch credential). | `createBatch`, `getBatch`, `dispatchBatch`, `getBatchHistory` |
| `/recalls` | Recalls (manufacturer) | Recall (revoke), hold (suspend) or release (reinstate) a batch; shows pharmacies and patients notified. | `createRecall`, `listRecalls` |
| `/alerts` | Alerts | Clone alerts and reports; status-change log; audit chain check. | `listAlerts`, `listRevocations`, `verifyAuditChain` |

The contract is `contracts/openapi.yaml` (v0.5). Never call Sethu from an app: the backend holds the key.
