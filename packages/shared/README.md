# @meditrust/shared

Everything two or more modules must agree on. Import from `@meditrust/shared`; never copy.

| File | What | Owner |
| --- | --- | --- |
| `src/credentials.ts` | Claim types per schema, string encoding helpers | M5 (with M4) |
| `src/api.ts` | `zod` request/response schemas mirroring `contracts/openapi.yaml` | M4 |
| `src/disclosure.ts` | Purpose → disclosed claims map | M4 (with M2) |
| `src/errors.ts` | Error codes and messages | M4 |
| `src/qr.ts` | `mt:<kind>:<base64url>` codecs and verify-web URLs (`doc` = permanent Doctor Identity QR, `rx` = Prescription Verification QR) | M3 (with M1, M2) |
| `src/merkle.ts` | Pack serial Merkle tree and proof verification | M4 |
| `src/rx-hash.ts` | Prescription `content_hash` (canonical JSON + salt) that the doctor's passkey and DID proof sign; WebAuthn challenge helper | M4 (M1 displays, M3 re-checks) |

Changes here are contract changes: open a PR, tag every module that imports the changed export.

```bash
npm run typecheck -w @meditrust/shared
npm test -w @meditrust/shared
```
