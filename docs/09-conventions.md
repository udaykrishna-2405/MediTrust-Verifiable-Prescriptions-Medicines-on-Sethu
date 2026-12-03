# 09 · Conventions

**Small rules that stop five people from colliding.**

## Git workflow

- `main` is always demo-able. No direct pushes; every change goes through a pull request.
- Branch names: `<module>/<short-topic>`, e.g. `m2/consent-screen`, `m4/refill-counter`, `contract/add-batch-field`.
- Commits: [Conventional Commits](https://www.conventionalcommits.org/) — `feat(vault): consent screen`, `fix(backend): nonce expiry`.
- One reviewer from another module approves each PR. Contract changes (`contracts/`, `schemas/`,
  `packages/shared/`) need M4 plus every affected module owner.
- Use the PR template; link the issue; tick the definition of done.

## Ports (dev)

| Service | Port |
| --- | --- |
| Backend API | 4000 |
| Doctor app | 5101 |
| Patient vault | 5102 |
| Pharmacy app | 5103 |
| Regulator view | 5104 |
| verify-web | 5105 |
| Postgres | 5432 |
| Redis | 6379 |
| IPFS API / gateway | 5001 / 8080 |

## Environment variables

See [`.env.example`](../.env.example). Apps read only `VITE_API_BASE_URL` and
`VITE_VERIFY_WEB_URL`. Everything else is backend-only.

## Code style

- TypeScript `strict: true` everywhere. ESLint + Prettier defaults (2 spaces, single quotes, semicolons).
- Validate every request and response body with `zod` schemas from `@meditrust/shared`.
- Names: files `kebab-case.ts`, React components `PascalCase.tsx`, DB columns `snake_case`, JSON `camelCase`,
  credential claims `snake_case` (as in `schemas/`).
- UI strings go through `t('key')` in vault and verify-web; keys in `src/locales/{en,ta,hi}.json`.

## Definition of done (every PR)

- [ ] Matches the module brief in `docs/08-team-modules.md`; nothing extra.
- [ ] Uses only contract endpoints and shared types; no invented fields.
- [ ] No PII in logs, URLs, localStorage or Postgres.
- [ ] Works on a 360 px wide phone screen.
- [ ] Runs against the mock (Prism or `SETU_MOCK=true`).
- [ ] README of the module updated if setup changed.

## Setu sandbox etiquette

- Only M5 (and M4 for issuance/verification) uses the live sandbox credentials.
- Never create DIDs or schemas from code paths that can loop or run in tests (lifetime quota: 50 DIDs, 10 schemas, 500 credentials).
- Do not brute-force or probe the sandbox; use only documented endpoints.
