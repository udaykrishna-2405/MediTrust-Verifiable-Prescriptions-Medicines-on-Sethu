# Open questions

**Ask the organisers before building the parts these affect.** Owner: M5. Update this file with the answer and date.

| # | Question | Affects | Fallback if the answer is "no" | Answer |
| --- | --- | --- | --- | --- |
| 1 | What is the endpoint (or console action) to flip a credential's revocation bit? | Used-up Rx, licence suspension, recalls (M4) | Keep status in our DB and fail verification in our rules layer; explain in pitch | _open_ |
| 2 | Exact request/response bodies and base URL of the sandbox REST API | Setu client (M4) | Mirror what the console does; adjust client | _open_ |
| 3 | Does the sandbox provide IPFS, or do teams bring their own? | Tier 2 (M4) | Local Kubo node / Pinata free tier | _open_ |
| 4 | Supported claim types beyond Text and enum (number, date, array)? | Schemas (M5) | Keep string encoding from `docs/06` | _open_ |
| 5 | Do predicate proofs (e.g. "age ≥ 18") work? | Paediatric dosing, age bands | Issuer-computed `age_band` | _open_ |
| 6 | Can `/presentations/create` be called for a platform-held holder by our backend on the holder's behalf? | Presentation broker (M4) | Patient uses console-style flow via backend proxy | _open_ |
| 7 | Will `/presentations/verify` accept an SD-JWT + KB-JWT built off-platform for a `did:key` holder? | v2 self-custody (M2) | Stay on v1 | _open_ |
| 8 | Hackathon duration, judging criteria, deliverables, submission deadline | Scope of P3/P4 | Plan for 24 h build | _open_ |
| 9 | Is `agent` a valid DID type in this sandbox (lecture yes, console shows Organization/Human)? | Stretch delegation | Use `human` type for the agent | _open_ |
| 10 | Can we read a credential's revocation bit without a presentation (a status endpoint)? | Live status on the Doctor Identity QR page (M4, M3) | Status from our revocation log, labelled `statusSource: revocation_log`; "Confirm in person" gives a ledger-verified answer | _open_ |
| 11 | Can a `did:sethu` DID document take an extra verification method (the doctor's passkey key), or can a doctor hold a `did:key`? | v2 doctor key custody (M4, M1) | v1: passkey bound in our DB + Setu-held DID key used only after a valid passkey assertion | _open_ |
| 12 | Can we run a mock Health Regulator DID that issues `PractitionerLicence`, or does a regulator persona exist in the sandbox? | T7 (M5) | Our own seeded `Health_Regulator_TN`, labelled "Demo regulator" / `DEMO-SEED` | _open_ |
| 13 | Policy: when a doctor's licence is suspended, are their earlier prescriptions still valid? | Dispense rules (M4, M3) | Our default: H1/X blocked, other drugs need a logged pharmacist review; confirm with a mentor or pharmacist | _open_ |

## Settled

| Question | Answer | Source |
| --- | --- | --- |
| Does Setu support per-credential revocation? | Yes, as an on-chain bit that verification checks | Lecture notes §3.5 |
| Where should PII live? | Never on-chain; Tier 2 encrypted IPFS, Tier 3 vault | Lecture notes §3 |
| Main REST endpoints | `/teams/register`, `/auth/login`, `/dids/create`, `/schemas/post`, `/credentials/issue`, `/presentations/create`, `/presentations/verify` | Lecture notes §5 |
| Holder DID can be `did:key` | Yes (issue form) | Sethu Console |
| Quotas | 50 DIDs created, 20 active, 5 issuers, 10 schemas, 500 credentials | Sethu Console |
