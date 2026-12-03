# Contracts

`openapi.yaml` is the contract between every app and `services/backend`. It mirrors
`packages/shared/src/api.ts` (zod) — change both in one PR.

```bash
npm run lint:contract        # Redocly lint
npm run mock:api             # Prism mock on http://localhost:4000 (paths start with /api)
```

Rules
- Frontends never call an endpoint that is not here.
- New field or endpoint → PR touching `openapi.yaml` + `api.ts`, reviewed by M4 and every caller.
- Breaking changes after P0 (see `docs/08-team-modules.md`) need the whole team's OK.
