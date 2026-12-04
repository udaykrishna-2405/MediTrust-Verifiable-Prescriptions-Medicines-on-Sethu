# Open questions

**Ask the organisers before building the parts these affect.** Owner: Uday (Sethu bootstrap). Update
this file with the answer and date. Answers marked *Team Guide* come from the Sethu Hackathon Team
Guide (private — do not copy its URLs or keys into this repo).

| # | Question | Affects | Fallback if the answer is "no" | Answer |
| --- | --- | --- | --- | --- |
| 5 | Do predicate proofs (e.g. "age ≥ 18") work? | Paediatric dosing, age bands | Issuer-computed `age_band` | _open_ |
| 6 | Can our backend call `POST /v1/presentations` for a platform-held patient DID on the patient's behalf after the patient approves in our vault? | Presentation broker (P1) | Patient approves in the Sethu Console flow; backend proxies | _open_ |
| 7 | Will `/v1/verify` accept an SD-JWT + KB-JWT built off-platform for a `did:key` holder? | v2 self-custody (P3) | Stay on platform-held keys | _open_ |
| 8 | Hackathon duration, deliverables, submission deadline | Scope | Plan for a 24 h build | _partly answered: judges look for innovation and a clear problem and solution_ |
| 11 | Can a `did:sethu` DID document take an extra verification method (a doctor-held key)? | v2 doctor key custody | v1: signed-in approval sealed by the backend (decision 012) | _open_ |
| 12 | May we run our own mock regulator DID that issues licences, or is there a regulator persona? | T1 | Our seeded `Health_Regulator_TN`, labelled "Demo regulator" / `DEMO-SEED` | _open_ |
| 13 | Policy: when a doctor's licence is suspended, are earlier orders still valid? | Dispense rules | Our default: H1/X blocked, others need a logged pharmacist review | _open_ |
| 14 | Can an asset be transferred to a DID we did not create (another team's pharmacy) — and does `/proof-bundle` include the full transfer chain? | T4 dispatch | Transfer only between our own DIDs in the demo | _open_ |
| 15 | Is a schema's `disclosable` list editable after approval, or does a change need a new `-v2` id? | Schema changes after bootstrap | Treat schemas as frozen after approval | _open_ |

## Settled

| Question | Answer | Source |
| --- | --- | --- |
| 1 · How is a credential revoked? | `POST /v1/credentials/{id}/revoke` (issuer only); also `/suspend` and `/reinstate` | Team Guide (2026-12-04) |
| 2 · Base URL and body format | REST under `/v1`, JSON bodies, `Authorization: Bearer sk_sethu_…`; errors `{ error: { code, message, detail } }`. Base URL lives only in `.env` | Team Guide (2026-12-04) |
| 4 · Claim types | Strings, booleans, whole numbers up to 2^53 − 1, arrays; `disclosable` only for top-level claims | Team Guide (2026-12-04) |
| 10 · Status without a presentation | `GET /v1/credentials/{id}/status` | Team Guide (2026-12-04) |
| Schema ids | Unique across the whole chain → prefix with `sudophish-`; approved by an organiser; other teams' approved schemas can be reused | Team Guide |
| Rate limit | ~60 requests/min per team; `RATE_LIMITED` with `Retry-After` | Team Guide |
| Assets | `POST /v1/assets`, `/transfer` (with `expected_owner_did`), `/history`, `/proof-bundle`; `metadata_hash` = `0x` + 64 hex | Team Guide |
| Verify checks | format, signature, issuer DID active, issuer approved, schema match, validity period, revocation, suspension, holder binding | Team Guide |
| Where PII lives | Never on-chain; test data only in the sandbox | Lecture notes, Team Guide |
| 3 · File storage | Not provided; teams keep their own. We store AES-GCM ciphertext in Postgres (decision 011) | Team Guide (2026-12-04) |
| App users | Teams keep their own users; Sethu manages DIDs, not logins (decision 011) | Team Guide (2026-12-04) |
| Quotas | 50 DIDs created, 20 active, 5 issuers, 10 schemas, 500 credentials | Sethu Console |
