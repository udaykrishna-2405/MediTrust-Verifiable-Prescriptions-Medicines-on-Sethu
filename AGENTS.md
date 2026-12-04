# AGENTS.md — rules for every person and every AI coding tool on MediTrust

This file is the single set of rules for anyone writing code in this repo: people in VS Code,
Claude Code (via `CLAUDE.md`), GitHub Copilot (via `.github/copilot-instructions.md`),
Antigravity, Cursor or anything else. If your tool does not load this file automatically, paste it
into the tool's project rules before you start. **Read it fully before generating code.**

## 1. What MediTrust is (one paragraph)

Verifiable doctors, prescriptions and medicines on **Sethu**, the private CyStar / IIT Madras DID /
verifiable-credential registry given only to winter-school participants (not the public "Setu"
API platform; do not use or reference that product).
Four trust triangles: **T1** doctor licence (government → doctor DID), **T2** pharmacy licence
(government → pharmacy), **T3** prescription (hospital issues after the doctor's passkey approval →
patient → pharmacy), **T4** medicine batch (manufacturer → batch DID → anyone). Details:
`docs/01-product-spec.md`, `docs/02-architecture.md`. Do not add credentials, triangles or flows
that are not in these docs.

## 2. Sources of truth — never contradict them

| What | File | Who may change it |
| --- | --- | --- |
| Every backend endpoint, request and response | `contracts/openapi.yaml` | Contract PR, approved by P1 + affected owners |
| Types and zod schemas (mirror of the contract) | `packages/shared/src/api.ts` | Same PR as the contract |
| Typed API client | `packages/shared/src/client.gen.ts` | **Generated** — `npm run gen:client`, never hand-edited |
| Credential claims | `schemas/*.schema.json`, `packages/shared/src/credentials.ts` | Contract PR |
| Error codes and messages | `packages/shared/src/errors.ts` | Contract PR |
| QR formats | `packages/shared/src/qr.ts` | Contract PR |
| What each verifier may see | `packages/shared/src/disclosure.ts` | Contract PR |
| Colours, fonts, spacing, components | `packages/ui` | P5 (brand) + P1 review |
| Ports, env vars, git workflow | `docs/09-conventions.md` | Team |

If you need something that is not in these files, **stop and open a "Contract change" issue**.
Do not invent an endpoint, field, error code, colour or component locally.

## 3. Hard rules for app code (`apps/*`)

1. **Call the backend only through `api` from `src/api.ts`** (the generated client). Never write
   `fetch('/api/...')` or axios calls, never type responses by hand.
2. **Build every screen from `@meditrust/ui`**: `AppShell`, `Page`, `Card`, `Button`, `TextField`,
   `SelectField`, `StatusBadge`, `ResultBanner`, `CheckList`, `KeyValue`, `QrCode`, `DataTable`,
   `EmptyState`, `ErrorNotice`. See `docs/12-ui-design-system.md`.
3. **No other CSS frameworks or component libraries** (no Tailwind, MUI, Bootstrap, Chakra, shadcn).
   No hard-coded colours, fonts or pixel spacing; use `var(--mt-...)` tokens if you must write CSS,
   in a small `src/*.css` file.
4. **Status colours and words come from `statusInfo()` / `StatusBadge`**: green = verified/active/
   genuine, amber = needs review, red = failed/revoked/recalled/used up. Never pick your own.
5. **QR codes**: build payloads only with `encodeQr` / `verifyWebUrl` from `@meditrust/shared` and
   render with `<QrCode>`. Scan with `html5-qrcode` and decode with `decodeQr`.
6. **Errors**: catch `MediTrustApiError`, show `<ErrorNotice error={e} />`. Never show raw JSON.
7. Keep the routes listed in `src/screens/index.ts`; replace `<Planned>` with the real screen.
8. Mobile-first: everything must work at 360 px wide; tap targets ≥ 48 px (the kit does this).

## 4. Hard rules for backend code (`services/backend`)

1. Implement `contracts/openapi.yaml` exactly; validate bodies with the zod schemas from
   `@meditrust/shared`; return errors as `{ error: { code, message } }` with codes from `errors.ts`.
2. Only the backend talks to Sethu and IPFS. API keys live in the backend `.env` only.
3. No patient health data in Postgres or logs (see `docs/02` §2 rule 2).
4. `SETHU_MOCK=true` must behave like live Sethu (revocation, nonce, audience).
5. Never create Sethu DIDs or schemas in loops or tests (quota: 50 DIDs lifetime).

## 5. Before you open a pull request

```bash
npm run check:client     # generated client matches the contract
npm run lint:contract    # contract is valid
npm run typecheck        # every package and app compiles
npm test                 # shared tests pass
npm run build:apps       # every app builds
```

CI runs the same commands; a red CI blocks the merge.

## 6. Ownership (who to ask)

| Person | Owns |
| --- | --- |
| P1 · Backend lead | `services/backend` (core), `packages/shared`, `contracts/` |
| P2 · Issuer apps | `apps/doctor`, `apps/regulator`, Sethu console bootstrap |
| P3 · Patient side | `apps/vault`, `apps/verify-web` |
| P4 · Pharmacy + medicine | `apps/pharmacy`, backend batches / packs / recalls / dispense, PII guard |
| P5 · Presentation + QA | `packages/ui` brand (logo, colours), `docs/`, `demo/`, slides, testing |

Work only inside your own folders. Touching someone else's folder needs their review.
