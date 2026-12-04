# 13 · Integration: how separately built modules fit together

**Each person builds alone (in Claude Code, Antigravity, VS Code or anything else), and the parts
still fit, because they share one contract, one generated client, one UI kit and one set of
checks.** Nothing below depends on which editor or AI tool you use.

## 1. The five things everyone shares

| Shared piece | Where | Guarantees |
| --- | --- | --- |
| API contract | `contracts/openapi.yaml` | Every endpoint, body and response is defined once |
| Types + zod schemas | `packages/shared/src/api.ts` | Backend validates with them; apps receive exactly these shapes |
| Generated client | `packages/shared/src/client.gen.ts` | Apps call `api.createPrescriptionDraft(...)`; wrong paths or bodies fail to compile; a drifting response throws `CONTRACT_MISMATCH` |
| UI kit | `packages/ui` | Same header, colours, buttons, statuses and QR codes in every app |
| Rules | `AGENTS.md` (+ `CLAUDE.md`, `.github/copilot-instructions.md`) | Every AI tool gets the same instructions |

## 2. How a module plugs in

```
apps/<your app>/src/api.ts        ← already there: api = createApiClient({ baseUrl, getToken })
apps/<your app>/src/screens/      ← screens; NAV in screens/index.ts, routes in App.tsx inside <SessionGate>
services/backend/                 ← implements every operationId in the contract
```

Every app was scaffolded from the same template: same Vite config, same `main.tsx`, same
`api.ts`, same `AppShell`. Do not rewrite these files; build inside `src/screens/`.

## 3. Running locally

```bash
npm install
npm run seed -w @meditrust/backend   # once (Postgres from docker compose or DATABASE_URL)
npm run dev -w @meditrust/backend    # real backend on :4000, mock Sethu
npm run dev -w @meditrust/vault      # app on http://localhost:5102
```

`npm run mock:api` (Prism, example data from the contract) still works for UI-only work, but it has
no state: use the real backend on mock Sethu for any flow.

## 4. Changing the contract (the only way to change an interface)

1. Open a "Contract change" issue: what, why, which apps are affected.
2. One PR (branch `contract/<topic>`) that changes **together**:
   `contracts/openapi.yaml` → `packages/shared/src/api.ts` → `npm run gen:client` → backend handler.
3. Uday and every affected owner approve. CI must be green.
4. Everyone pulls `develop`; TypeScript shows every place that needs updating.

## 5. Fixed integration points

| Item | Value | Defined in |
| --- | --- | --- |
| Backend base URL | `VITE_API_BASE_URL` (default `http://localhost:4000`), paths start with `/api` | `.env.example` |
| Auth | `Authorization: Bearer <token>` from `login` → `verifyPasskey` / `registerPasskey` / `skipPasskey` (or `registerPatient`), stored in `sessionStorage` key `meditrust.token` | `apps/*/src/api.ts` |
| Errors | `{ error: { code, message } }`, codes in `errors.ts`, surfaced as `MediTrustApiError` | `packages/shared` |
| Polling | Every 1 s, at most 120 s, for presentation requests and doctor checks | `contracts/openapi.yaml` header |
| QR payloads | `mt:<kind>:<base64url JSON>`; URLs `/d/`, `/o/`, `/p/`, `/t/` on verify-web | `packages/shared/src/qr.ts` |
| Ports | Backend 4000, doctor 5101, vault 5102, pharmacy 5103, regulator 5104, verify-web 5105, lab 5106 | `docs/09` |
| Dates | ISO 8601 UTC strings | `packages/shared/src/api.ts` |
| Claim values | Whole numbers for counts, strings for money and dates | decision 010 |

## 6. Automatic checks (CI, on every pull request)

| Check | Command | Catches |
| --- | --- | --- |
| Contract valid | `npm run lint:contract` | Broken OpenAPI |
| Contract generated | `npm run check:contract` | Contract, zod mirror or client edited by hand or not regenerated |
| Types | `npm run typecheck` | An app calling an endpoint wrongly, a missing field, a wrong component prop |
| Tests | `npm test` | Shared logic (QR, Merkle, hashes, client error handling) |
| Builds | `npm run build:apps` | An app that would not start on demo day |

## 7. Integration day checklist

- [ ] Backend runs with `SETHU_MOCK=true`; `GET /api/health` returns `ok` .
- [ ] Every app's screens pass on the mock, then on the real backend, then on live Sethu.
- [ ] Run the demo script (`docs/07`) end to end on two phones and the laptop.
- [ ] No `CONTRACT_MISMATCH` errors in any browser console.
- [ ] Every screen uses `AppShell` + kit components (reviewed side by side before merge).
