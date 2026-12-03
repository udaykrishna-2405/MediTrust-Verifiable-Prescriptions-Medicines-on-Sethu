# 04 · Security

**Every check is cryptographic, every presentation is single-use, revocation is on-chain, and the
two attacks no system can stop are made visible instead.**

## 1. Security features (and who implements them)

| # | Feature | How | Owner |
| --- | --- | --- | --- |
| 1 | Zero PII on-chain | Only DIDs, keys, schemas, hashes, revocation bits on Setu | M4, M5 |
| 2 | Nonce + audience binding | Every presentation bound to one verifier and one fresh 128-bit nonce; requests expire in 120 s | M4 |
| 3 | Selective disclosure | Purpose → allowed claims map (`packages/shared/src/disclosure.ts`); vault shows consent screen | M2, M4 |
| 4 | On-chain revocation bits | Licence suspension, used-up Rx, recalled batch | M4 |
| 5 | Issuer scoping | Each issuer DID approved only for its own schemas | M5 |
| 6 | Affiliation gate before issuance | Hospital signs only while the doctor's `DoctorAffiliation` is active | M4 |
| 6b | Issuer-only revocation | Backend refuses a revoke unless the caller's org DID issued that credential (`NOT_ISSUER`); everyone else files a report | M4 |
| 6c | Stockist check at the counter | A pack sells only if the pharmacy holds an active `AuthorisedStockist` from that pack's manufacturer | M4, M3 |
| 7 | Passkey step-up signing | WebAuthn assertion required per prescription; user verification `required` | M1, M4 |
| 8 | Server-side Setu credentials | Bearer JWT + API key only in backend env | M4 |
| 9 | Verifier licence check in vault | Vault refuses requests whose audience lacks an active `PharmacyLicence` (dispense) or is not a known verifier (claims) | M2, M4 |
| 10 | Refill counter | `UPDATE ... SET quantity_left = quantity_left - $1 WHERE quantity_left >= $1` (atomic) | M4 |
| 11 | Medicine proofs | Batch DID, Merkle proof per pack, receipt links pack to buyer | M4, M3 |
| 12 | Clone detection | Same serial: > 3 public scans in 24 h, or two scans > 100 km apart within 2 h → flag | M4, M5 |
| 13 | Encrypted Tier 2 | AES-256-GCM before IPFS; key in vault or QR fragment, never on IPFS | M4, M2 |
| 14 | Phone-anchored identity | DID only after OTP; store `sha256(phone + PHONE_PEPPER)` | M4, M2 |
| 15 | Tamper-evident audit log | `hash = sha256(prev_hash + event_json)` chain; verify endpoint | M4 |
| 16 | Rate limits | Redis: OTP 3/10 min per phone, verify 60/min per IP | M4 |
| 17 | Consortium resilience | Setu BFT, 7 sandbox validators | (pitch) |
| 18 | DPDP compliance | Delete vault + IPFS object → document gone; hash irreversible | (pitch) |

## 2. Threat model

| Attack | Defence | Residual risk |
| --- | --- | --- |
| Forged paper prescription | No valid signature from an approved issuer DID | — |
| Photocopy used at many pharmacies | Refill counter, then revocation bit | — |
| Screenshot / replayed presentation | Nonce + audience binding, 120 s request expiry | Stolen unlocked phone |
| Fake or suspended doctor | Hospital revokes the affiliation → doctor cannot sign; live QR fails | Rx issued before revocation valid until expiry or hospital cancels them |
| Old-formulation or recalled stock sold | Batch revoked → counter blocks sale; receipt + ledger time = evidence pack | Cash sales outside MediTrust leave no signed receipt |
| Pharmacy diverting a brand | Manufacturer revokes stockist credential; regulator alerted | Pharmacy licence decision stays with the government |
| Manufacturer abusing revocation against a pharmacy | Manufacturer can revoke only its own stockist credential, never the government licence | Commercial dispute, outside MediTrust |
| Copied doctor QR | QR is a session id that refreshes every 30 s; photo shown | Colluding real doctor relaying a live QR |
| Ghost pharmacy | No `PharmacyLicence` → vault refuses to present | — |
| Counterfeit pack with copied QR | Clone detection; "already dispensed elsewhere" | First scan before the genuine pack sells |
| Edited bill amount | Signature check fails | — |
| Employer learns medicines | `claim-employer` purpose cannot request `items` | — |
| IPFS leak | Encrypted; keys not on IPFS | — |
| Backend database breach | Only hashes, counters, licence status | Metadata (timing, counts) |
| Pharmacy sells without Rx | Not preventable; detected when purchases exceed verified sales | Needs purchase data |
| Corrupt licensed doctor | Not preventable; every Rx signed, volume anomalies flagged | Audit, not a block |
| Licence obtained with forged degree | Outside Setu: regulator is the issuer | Revoked once discovered |
| Platform-held holder keys (v1) | Disclosed; v2 self-custody | Trust in sandbox operator |
| Setu API key leak | Server-only, `.env` never committed, rotate via console | — |

## 3. Secure coding rules for all modules

- Never log credentials, presentations, OTPs, phone numbers or diagnoses. Log ids and hashes only.
- Never put a credential, diagnosis or phone number in a URL query string.
- All inputs validated with `zod` schemas from `packages/shared`.
- HTTPS everywhere except `localhost` (WebAuthn and camera need it on phones).
- `.env` files are git-ignored. Secrets go in the team's private channel, not in issues or PRs.
- Do not call the real Setu sandbox from tests or loops (quota). Use `SETU_MOCK=true`.
