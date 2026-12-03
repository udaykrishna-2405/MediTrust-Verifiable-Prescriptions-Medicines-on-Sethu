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
| 6 | Licence + affiliation gate before issuance | Hospital issues only while the doctor's DID holds an active regulator `PractitionerLicence` **and** an active `DoctorAffiliation` from that hospital with `prescribing_rights = yes`; checked at draft and again at authorisation | M4 |
| 6a | Doctor authorisation bound to content | Passkey challenge = `content_hash` of the exact prescription; DID proof = licence presentation with nonce = `content_hash`, audience = hospital DID; the issued VC carries the same hash. Changing one character breaks all three | M1, M4 |
| 6d | Salted content hash | 32-byte random salt inside the hash, never shown to pharmacies, so hidden fields (diagnosis) cannot be guessed by hashing candidates | M4 |
| 6b | Issuer-only revocation | Backend refuses a revoke unless the caller's org DID issued that credential (`NOT_ISSUER`); everyone else files a report | M4 |
| 6c | Stockist check at the counter | A pack sells only if the pharmacy holds an active `AuthorisedStockist` from that pack's manufacturer | M4, M3 |
| 7 | Passkey bound to the doctor's DID | WebAuthn assertion per prescription and per live check; user verification `required`; passkey row bound to one doctor DID; signature counter must increase | M1, M4 |
| 7b | Two doctor QRs with different jobs | Permanent Doctor Identity QR holds only a DID (status page, no secrets); live "Confirm in person" needs the doctor's passkey and shows a matching 4-digit code. The Prescription QR holds a random token stored only as a hash; its page shows no drug, diagnosis or patient | M1, M3, M4 |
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
| Hospital insider issues a prescription in a doctor's name | Issuance requires that doctor's passkey assertion over the content hash plus a DID proof; the pharmacy and the Prescription QR page re-check both | A compromised backend could misuse the v1 platform-held doctor DID key, but not the passkey: the stored assertion would be missing or invalid |
| Prescription edited after the doctor signed (dose, quantity) | Content hash changes → passkey assertion and DID proof no longer match → `AUTHORISATION_MISMATCH` | — |
| Stolen doctor phone | Passkey needs the doctor's biometric/PIN; hospital revokes the passkey binding; regulator can suspend the licence | Unlocked phone with the doctor coerced |
| Photocopy used at many pharmacies | Refill counter, then revocation bit | — |
| Screenshot / replayed presentation | Nonce + audience binding, 120 s request expiry | Stolen unlocked phone |
| Fake doctor with a real clinic or a real hospital job | No regulator `PractitionerLicence` on their DID → hospital cannot affiliate them, cannot sign; Doctor Identity QR shows "unknown" | A real regulator must issue the licence (demo uses a mock) |
| Doctor suspended by the regulator | Regulator revokes the `PractitionerLicence` → signing blocked at once, hospitals alerted, Doctor Identity QR turns red | Prescriptions issued before suspension: H1/X blocked at the counter, others need pharmacist review |
| Doctor leaves the hospital | Hospital revokes the `DoctorAffiliation` → cannot sign for that hospital; licence and other affiliations unaffected | — |
| Old-formulation or recalled stock sold | Batch revoked → counter blocks sale; receipt + ledger time = evidence pack | Cash sales outside MediTrust leave no signed receipt |
| Pharmacy diverting a brand | Manufacturer revokes stockist credential; regulator alerted | Pharmacy licence decision stays with the government |
| Manufacturer abusing revocation against a pharmacy | Manufacturer can revoke only its own stockist credential, never the government licence | Commercial dispute, outside MediTrust |
| Copied or printed Doctor Identity QR shown by an impostor | QR proves only that the named doctor is licensed; page shows the register photo and says "compare the photo"; "Confirm in person" needs the real doctor's passkey and a matching code on both screens | Real doctor colluding by approving remotely |
| Prescription QR shared or photographed | Token reveals only authenticity and dispensing status, no drug/diagnosis/patient; dispensing still needs the patient's consent in the vault | Someone learns that a prescription exists and how often it was filled |
| Ghost pharmacy | No `PharmacyLicence` → vault refuses to present | — |
| Counterfeit pack with copied QR | Clone detection; "already dispensed elsewhere" | First scan before the genuine pack sells |
| Edited bill amount | Signature check fails | — |
| Employer learns medicines | `claim-employer` purpose cannot request `items` | — |
| IPFS leak | Encrypted; keys not on IPFS | — |
| Backend database breach | Only hashes, counters, licence status | Metadata (timing, counts) |
| Pharmacy sells without Rx | Not preventable; detected when purchases exceed verified sales | Needs purchase data |
| Corrupt licensed doctor | Not preventable; every Rx signed, volume anomalies flagged | Audit, not a block |
| Licence obtained with forged degree | Outside Setu: regulator is the issuer | Revoked once discovered |
| Mock regulator in the demo | Every PractitionerLicence says `register_source = DEMO-SEED` and every screen shows "Demo regulator" | Not a real registration check until a council runs the issuer DID |
| Platform-held holder keys (v1) | Disclosed; v2 self-custody | Trust in sandbox operator |
| Setu API key leak | Server-only, `.env` never committed, rotate via console | — |

## 3. Secure coding rules for all modules

- Never log credentials, presentations, OTPs, phone numbers or diagnoses. Log ids and hashes only.
- Never put a credential, diagnosis or phone number in a URL query string.
- All inputs validated with `zod` schemas from `packages/shared`.
- HTTPS everywhere except `localhost` (WebAuthn and camera need it on phones).
- `.env` files are git-ignored. Secrets go in the team's private channel, not in issues or PRs.
- Do not call the real Setu sandbox from tests or loops (quota). Use `SETU_MOCK=true`.
