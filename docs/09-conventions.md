# 09 · Conventions

**Small rules that stop five people from colliding.**

## Git workflow

| Branch | Holds | How changes arrive |
| --- | --- | --- |
| `main` | Design, docs, contracts + working code at each milestone | PR from `develop` only (1 approval) |
| `develop` | All code being integrated | PRs from feature branches (1 approval, green CI) |
| `m1/…` … `m5/…`, `contract/…`, `ui/…`, `docs/…` | One person's current task | That person pushes |

- Start every task from `develop`: `git checkout develop && git pull && git checkout -b m2/consent-screen`.
- Work only inside your own folders (`AGENTS.md` §6). Shared folders (`contracts/`, `schemas/`,
  `packages/shared/`, `packages/ui/`) change only in `contract/…` or `ui/…` branches.
- `main` is always demo-able. No direct pushes to `main` or `develop`.
- Branch names: `<module>/<short-topic>`, e.g. `m2/consent-screen`, `m4/refill-counter`, `contract/add-batch-field`.
- Commits: [Conventional Commits](https://www.conventionalcommits.org/) — `feat(vault): consent screen`, `fix(backend): nonce expiry`.
- One reviewer from another module approves each PR. Contract changes (`contracts/`, `schemas/`,
  `packages/shared/`) need P1 plus every affected module owner; UI kit changes need P5 plus one app owner.
- Use the PR template; link the issue; tick the definition of done.

## Ports (dev)

| Service | Port |
| --- | --- |
| Backend API | 4000 |
| Doctor app | 5101 |
| Patient vault | 5102 |
| Pharmacy app | 5103 |
| Regulator + manufacturer | 5104 |
| verify-web | 5105 |
| Lab app | 5106 |
| Postgres | 5432 |
| Redis | 6379 |
| IPFS API / gateway | 5001 / 8080 |

## Environment variables

See [`.env.example`](../.env.example). Apps read only `VITE_API_BASE_URL` and
`VITE_VERIFY_WEB_URL`. Everything else is backend-only.

## Code style

- TypeScript `strict: true` everywhere. ESLint + Prettier defaults (2 spaces, single quotes, semicolons).
- Validate every request and response body with `zod` schemas from `@meditrust/shared`.
- Apps call the backend only through the generated client (`api` in `src/api.ts`); see `docs/13`.
- Apps build UI only from `@meditrust/ui`; no Tailwind or other UI libraries; see `docs/12`.
- Names: files `kebab-case.ts`, React components `PascalCase.tsx`, DB columns `snake_case`, JSON `camelCase`,
  credential claims `snake_case` (as in `schemas/`).
- UI strings go through `t('key')` in vault and verify-web; keys in `src/locales/{en,ta,hi}.json`.

## Definition of done (every PR)

- [ ] Matches the module brief in `docs/08-team-modules.md`; nothing extra.
- [ ] Uses only contract endpoints and shared types; no invented fields.
- [ ] No PII in logs, URLs, localStorage or Postgres.
- [ ] Works on a 360 px wide phone screen.
- [ ] Uses `@meditrust/ui` components and the generated `api` client only.
- [ ] `npm run check:contract`, `lint:contract`, `typecheck`, `test` and `build:apps` pass locally.
- [ ] Runs against the mock (Prism or `SETHU_MOCK=true`).
- [ ] README of the module updated if setup changed.

## Sethu sandbox etiquette

- Only M5 (and M4 for issuance/verification) uses the live sandbox credentials.
- Never create DIDs or schemas from code paths that can loop or run in tests (lifetime quota: 50 DIDs, 10 schemas, 500 credentials).
- Do not brute-force or probe the sandbox; use only documented endpoints.
