# Public verify site — `apps/verify-web`

**Owner:** P3 (patient side) · **Port:** 5105 · **Demo login:** no login

**Goal:** Anyone with a phone camera checks a medicine pack, a prescription, a doctor or a pharmacy / lab counter — no app, no sign-in.

## Start

```bash
npm install                                 # once, from the repo root
npm run seed -w @meditrust/backend          # once
npm run dev -w @meditrust/backend           # API on :4000
npm run dev -w @meditrust/verify-web
```

Built from `@meditrust/ui` ([docs/12](../../docs/12-ui-design-system.md)); calls the backend only through
`api` ([docs/13](../../docs/13-integration.md)); follows [AGENTS.md](../../AGENTS.md).

## Screens and the endpoints they call

| Route | Screen | What it does | API calls |
| --- | --- | --- | --- |
| `/` | Landing | Logo header, "Sign in as" strip and workspace cards linking to every app, how trust flows. | — |
| `/check` | Check | Scanner that routes to the right page. | — |
| `/p/:payload` | Pack | Genuine / recalled / held / expired / sold / suspected copy, batch journey, report. | `verifyPack`, `getBatchHistory`, `createReport` |
| `/o/:payload` | Order | Order is real, doctor licence, doctor's approval, fills — no medical details. | `verifyOrderQr` |
| `/d/:payload` | Doctor | Profile + photo, amber until "Confirm in person" (match code approved from the doctor's signed-in account). | `getDoctorProfile`, `startDoctorCheck`, `getDoctorCheck`, `createReport` |
| `/t/:payload` | Trusted counter | Licence of the pharmacy, lab or manufacturer, checked live. | `checkLicence`, `createReport` |
| `/recalls` | Recalls | Public list of recalls and holds. | `listRecalls` |

The contract is `contracts/openapi.yaml` (v1.0.0). Never call Sethu from an app: the backend holds the key.
