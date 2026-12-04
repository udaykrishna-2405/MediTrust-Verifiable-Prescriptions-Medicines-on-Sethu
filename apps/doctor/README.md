# Doctor app — `apps/doctor` (M1)

**Owner:** P2 (doctor + lab + regulator apps) · **Port:** 5101 · **Brief:** [docs/08-team-modules.md](../../docs/08-team-modules.md)

**Goal:** A licensed doctor issues a prescription or test order from their own DID in under 30 seconds, approved with their passkey (T2), and proves their licence with a permanent Doctor Identity QR (T1).

## Start

```bash
npm install                        # once, from the repo root
npm run mock:api                   # contract mock on :4000 (until the backend is up)
npm run dev -w @meditrust/doctor
```

Already scaffolded: `AppShell`, routes in `src/screens/index.ts`, the API client in `src/api.ts`.
Replace each `<Planned>` route with a real screen built from `@meditrust/ui`
([docs/12](../../docs/12-ui-design-system.md)); call the backend only through `api`
([docs/13](../../docs/13-integration.md)); follow [AGENTS.md](../../AGENTS.md).

## Screens and the endpoints they call

| Route | Screen | What it does | API calls |
| --- | --- | --- | --- |
| `/` | Home | Signed-in doctor: own DID, licence status from Sethu (Demo regulator), quick actions. Licence suspended → banner, ordering disabled. | `getMe`, `getMyLicence` |
| `/order` | New order | Scan patient mt:pat QR → Medicine or Test → Review (summary + 8-char content hash) → Approve with passkey → Order QR + print slip. | `createOrderDraft`, `issueOrder` |
| `/history` | History | My orders with fill status (e.g. 5 of 10 given); cancel with reason (revokes on Sethu). | `listMyOrders`, `cancelOrder` |
| `/reports` | Patient reports | Ask a patient to share a lab report or receipt (purpose report-to-doctor) and see it verified. | `createPresentationRequest`, `getPresentationRequest` |
| `/identity` | My Doctor QR | Permanent Doctor Identity QR (verifyWebUrl(base,'doc',{v:1,did})) + live check requests with match code. | `getDoctorProfile`, `listPendingDoctorChecks`, `respondDoctorCheck` |

The contract is `contracts/openapi.yaml` (v0.5). Never call Sethu from an app: the backend holds the key.
