# @meditrust/shared

Everything two or more modules must agree on. Import from `@meditrust/shared`; never copy.

| File | What | Owner |
| --- | --- | --- |
| `src/api.ts` | zod request/response schemas — **generated** with `contracts/openapi.yaml` by `scripts/build-contract.py` | P1 |
| `src/client.gen.ts` | Typed API client — **generated** by `npm run gen:client` | P1 |
| `src/credentials.ts` | Claim types for the 4 `sudophish-*` schemas, revoke / suspend reasons | P1 (with P2) |
| `src/disclosure.ts` | Purpose → disclosed claims map (dispense, run-test, report-to-doctor, claim-insurer, claim-employer, doctor-licence) | P1 (with P3) |
| `src/errors.ts` | Error codes and messages (incl. mapped Sethu errors) | P1 |
| `src/qr.ts` | `mt:<kind>:<base64url>` codecs and verify-web URLs (`doc` Doctor Identity QR `/d/`, `ord` Order QR `/o/`, `pack` `/p/`) | P3 (with P2, P4) |
| `src/merkle.ts` | Pack serial Merkle tree and proof verification | P4 |
| `src/order-hash.ts` | Order `content_hash` (canonical JSON + salt) the doctor approves (sealed by the backend); `sha256Hex` for asset metadata hashes | P1 (P2 displays it) |
| `src/http.ts` | Request helper, `MediTrustApiError`, `CONTRACT_MISMATCH` | P1 |

A test checks that the zod `Purpose` enum, `disclosure.ts`, `credentials.ts` reasons and the JSON
schemas in `/schemas` agree. Changes here are contract changes: open a PR, tag every module that
imports the changed export.

```bash
npm run typecheck -w @meditrust/shared
npm test -w @meditrust/shared
```
