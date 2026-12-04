# Copilot instructions for MediTrust

Follow the rules in the repository root `AGENTS.md` exactly. Most important:

- Call the backend only through the generated client (`api` from `src/api.ts`, built on
  `createApiClient` in `@meditrust/shared`). Never write fetch calls or hand-typed responses.
- Build UI only from `@meditrust/ui` components and `var(--mt-...)` tokens. No Tailwind, MUI or
  other UI libraries; no hard-coded colours.
- Never invent endpoints, fields, error codes or QR formats; they live in `contracts/openapi.yaml`
  and `packages/shared`. Open a contract-change issue instead.
- No patient data in logs, URLs, localStorage or Postgres.
