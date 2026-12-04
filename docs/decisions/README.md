# Architecture decision records

Short notes on why we chose what we chose. New decision → new file `NNN-title.md` via PR.

| # | Decision | Status |
| --- | --- | --- |
| [001](001-platform-held-holder-keys-v1.md) | v1 uses Sethu platform-held holder keys; self-custody is v2 | Accepted |
| [002](002-refill-counter-plus-revocation.md) | Refill counter in our DB, revocation bit when it reaches zero | Accepted |
| [003](003-presentation-broker.md) | Presentations go through a backend broker, QR carries only a request id | Accepted |
| [004](004-merkle-proofs-per-pack.md) | One batch credential + Merkle proof per pack, not one credential per pack | Accepted |
| [005](005-hospital-as-issuer.md) | Only hospitals issue prescriptions | Accepted (affiliations replaced by a prescriber list in 009) |
| [006](006-strings-for-claim-values.md) | Encode numbers, dates and lists as strings in claims | Accepted (revisit after open question 4) |
| [007](007-issuer-only-revocation.md) | Each issuer revokes only its own credentials; reasons logged off-chain | Accepted (stockist credential dropped in 009) |
| [008](008-doctor-identity-and-authorisation.md) | Each doctor has their own DID and a government `PractitionerLicence`; the doctor approves (passkey over a content hash), the hospital issues; two separate QRs | Accepted (DID proof moved to v2 in 009) |
| [009](009-four-triangles.md) | Four trust triangles; whoever can vouch for a fact issues it; government = root of trust, not signer of everything | Accepted |
