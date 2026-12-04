# Pharmacy app — `apps/pharmacy` (M3)

**Owner:** P4 (pharmacy + batches) · **Port:** 5103 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** A licensed pharmacy verifies a doctor's order without seeing the diagnosis, gives only what is left on it, sells only genuine stock it received, and gives the patient a signed receipt.

## Start

```bash
npm install                        # once, from the repo root
npm run mock:api                   # contract mock on :4000 (until the backend is up)
npm run dev -w @meditrust/pharmacy
```

Already scaffolded: `AppShell`, routes in `src/screens/index.ts`, the API client in `src/api.ts`.
Replace each `<Planned>` route with a real screen built from `@meditrust/ui`
([docs/12](../../docs/12-ui-design-system.md)); call the backend only through `api`
([docs/13](../../docs/13-integration.md)); follow [AGENTS.md](../../AGENTS.md).

## Screens and the endpoints they call

| Route | Screen | What it does | API calls |
| --- | --- | --- | --- |
| `/` | Dispense | Scan Order QR → patient shares medicine fields (purpose dispense) → checklist (Sethu checks + doctor passkey + licence + fills left) → scan packs → dispense → receipt to patient. | `createPresentationRequest`, `getPresentationRequest`, `verifyPack`, `createDispense` |
| `/stock` | Stock | Batches received from manufacturers (batch credentials) with status; chain of custody per batch. | `listStock`, `getBatchHistory` |
| `/returns` | Returns | Recalled, held or expired stock to send back; record the return. | `listStockToReturn`, `returnStock`, `listRecalls` |

The contract is `contracts/openapi.yaml` (v0.5). Never call Sethu from an app: the backend holds the key.
