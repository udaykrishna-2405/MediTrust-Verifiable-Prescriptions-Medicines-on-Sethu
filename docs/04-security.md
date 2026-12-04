# 04 · Security

**Every check is cryptographic, every presentation is single-use, status lives on Sethu, and the
attacks no system can stop are made visible instead.**

## 1. Security features

| # | Feature | How | Owner |
| --- | --- | --- | --- |
| 1 | Zero PII on-chain | Only DIDs, schemas, approvals, status and asset hashes on Sethu | Uday |
| 2 | Nonce + audience binding | Every presentation bound to one verifier DID and a fresh 128-bit nonce; requests expire in 120 s | Uday |
| 3 | Purpose-based selective disclosure | `disclosure.ts` fixes what each purpose may see; the vault consent screen shows it; the backend rejects anything more | P3, Uday |
| 4 | Live status | Revoke (permanent) and suspend / reinstate (reversible) on Sethu; `/v1/verify` checks both | Uday, P4 |
| 5 | Issuer scoping | Each issuer DID approved only for its own schema | P2 |
| 6 | Licence gate before issuing | A doctor order is issued only if the doctor's licence status is `active` on Sethu (draft and again at approval); dispatch only to a pharmacy with an active licence | Uday, P4 |
| 7 | Doctor approval bound to content | The signed-in doctor confirms the salted `content_hash` of the exact order; the backend seals the approval (HMAC under `SERVER_SECRET`) and the credential carries the hash. One changed character → `AUTHORISATION_MISMATCH` | P2, Uday |
| 8 | Approval bound to the doctor | Only the drafting doctor's session can issue; the seal covers the doctor DID; tampering → `authorisation_invalid` | Uday |
| 9 | Issuer-only lifecycle | Backend refuses revoke / suspend unless the caller's DID issued it (`NOT_ISSUER`); others file a report | Uday |
| 10 | Verifier licence check | Vault refuses to share with a verifier whose T1 licence is not active | P3, Uday |
| 11 | Fill counter + revoke at zero | Atomic `UPDATE … WHERE quantity_left >= $1`; at 0 the order is revoked on Sethu | Uday |
| 12 | Pack proofs | Merkle proof per pack; the selling pharmacy must hold the batch credential; batch must be active | P4 |
| 13 | Clone detection | Same serial: > 3 public scans in 24 h, or two scans > 100 km apart within 2 h → flag | P4 |
| 14 | Recall without patient lists | Batch numbers live on the patient's own receipt; matching happens in the vault | P4, P3 |
| 15 | Server-only Sethu key | `sk_sethu_…` only in the backend `.env`; rate-limited queue | Uday |
| 16 | Encrypted files | AES-256-GCM per file, ciphertext in Postgres; sha256 signed into the credential and checked in the browser before decrypting | Uday, P3 |
| 17 | Accounts and sessions | Email + password (scrypt, peppered email hash, generic `LOGIN_FAILED`); one-step sign-in for every role (no passkeys, decision 012); session tokens stored as sha256; pending logins expire | Uday |
| 19 | Health ID before an order | Draft refused without a verified `patient-identity` presentation for the same patient (T0) | Uday, P2 |
| 20 | B2B licence checks | Dispatch refused to unlicensed pharmacy; dispense refused from a maker whose licence is no longer active | Uday, P4 |
| 18 | Tamper-evident audit log | Hash chain + verify endpoint | Uday |

## 2. Threat model

| Attack | Defence | Residual risk |
| --- | --- | --- |
| Forged paper prescription or test slip | No credential from an approved doctor DID; the Order QR page says "not found" | — |
| Insider issues an order in a doctor's name | Needs that doctor's signed-in session to confirm the content hash; the approval is sealed | A stolen doctor password, or a compromised backend with `SERVER_SECRET`, could approve |
| Order edited after approval | Hash changes → `AUTHORISATION_MISMATCH` | — |
| Photocopy used at many pharmacies | Counter, then revocation at zero | — |
| Replayed presentation | Nonce + audience, 120 s expiry | Stolen unlocked phone |
| Fake doctor | No licence on their DID → cannot issue; Doctor QR shows "unknown" | Demo regulator is a mock |
| Suspended doctor | New orders blocked at once; earlier H1/X orders blocked, others need pharmacist review | Policy to confirm (open question 13) |
| Ghost or unlicensed pharmacy | Vault refuses to share; manufacturer cannot dispatch to it | — |
| Edited lab report PDF | Only the signed `test_report` credential counts; the PDF hash/key come from it | — |
| Pharmacy sells a batch it never received | Pack check requires the pharmacy's batch credential (`BATCH_NOT_RECEIVED`) | Cash sales outside MediTrust |
| Recalled stock sold | Batch credential revoked → counter blocks; receipt with batch + time = evidence | — |
| Copied pack QR | Clone detection; "already sold elsewhere" | First scan before the genuine sale |
| Copied Doctor Identity QR | Photo + "Confirm in person" approved from the real doctor's signed-in account with a matching code | Real doctor approving remotely |
| Order QR photographed | Shows only authenticity and fill status | Someone learns an order exists |
| Database breach | Hashes, counters, logs; names, drafts, results and files are ciphertext under `SERVER_SECRET` | Metadata (timing, counts); full exposure if `SERVER_SECRET` also leaks |
| Sethu key leak | Server-only, never committed; pause/rotate via organisers (`KEY_PAUSED`) | — |
| Platform-held keys (v1) | Disclosed; v2 self-custody | Trust in the sandbox operator |

## 3. Secure coding rules

- Never log credentials, presentations, passwords, emails, names, diagnoses or the Sethu key.
- Never put a credential, diagnosis or email in a URL query string.
- Validate every input with the zod schemas from `@meditrust/shared`.
- HTTPS everywhere except `localhost` (the camera needs it on phones).
- No live Sethu calls from tests or loops; `SETHU_MOCK=true`.
