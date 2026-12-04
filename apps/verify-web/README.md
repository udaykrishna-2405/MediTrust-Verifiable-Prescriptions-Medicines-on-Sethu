# Verify app — `apps/verify-web` (M4)

**Owner:** P3 (vault + verify-web) · **Port:** 5105 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** Anyone with a phone camera can check a pack, an Order QR or a doctor — no app, no login.

## Start

```bash
npm install                        # once, from the repo root
npm run mock:api                   # contract mock on :4000 (until the backend is up)
npm run dev -w @meditrust/verify-web
```

Already scaffolded: `AppShell`, routes in `src/screens/index.ts`, the API client in `src/api.ts`.
Replace each `<Planned>` route with a real screen built from `@meditrust/ui`
([docs/12](../../docs/12-ui-design-system.md)); call the backend only through `api`
([docs/13](../../docs/13-integration.md)); follow [AGENTS.md](../../AGENTS.md).

## Screens and the endpoints they call

| Route | Screen | What it does | API calls |
| --- | --- | --- | --- |
| `/` | Check | Scan or paste any MediTrust QR. | — |
| `/p/:payload` | Pack | Genuine / recalled / on hold / expired / already sold / suspected clone; batch chain of custody; report. | `verifyPack`, `getBatchHistory`, `createReport` |
| `/o/:payload` | Order | Is this prescription or test slip real? Doctor licensed, passkey-approved, fill status — no medical details. | `verifyOrderQr` |
| `/d/:payload` | Doctor | Licence status + photo; Confirm in person (live check with match code); report. | `getDoctorProfile`, `startDoctorCheck`, `getDoctorCheck`, `createReport` |
| `/recalls` | Recalls | Public recall feed. | `listRecalls` |

The contract is `contracts/openapi.yaml` (v0.5). Never call Sethu from an app: the backend holds the key.
