# Architecture decision records

Short notes on why we chose what we chose. New decision → new file `NNN-title.md` via PR.

| # | Decision | Status |
| --- | --- | --- |
| [001](001-platform-held-holder-keys-v1.md) | v1 uses Setu platform-held holder keys; self-custody is v2 | Accepted |
| [002](002-refill-counter-plus-revocation.md) | Refill counter in our DB, revocation bit when it reaches zero | Accepted |
| [003](003-presentation-broker.md) | Presentations go through a backend broker, QR carries only a request id | Accepted |
| [004](004-merkle-proofs-per-pack.md) | One batch credential + Merkle proof per pack, not one credential per pack | Accepted |
| [005](005-hospital-as-issuer.md) | Only hospitals issue prescriptions; doctors hold hospital-issued affiliations | Accepted (extended by 008) |
| [006](006-strings-for-claim-values.md) | Encode numbers, dates and lists as strings in claims | Accepted (revisit after open question 4) |
| [007](007-issuer-only-revocation.md) | Each issuer revokes only its own credentials; manufacturers get a stockist credential; reasons logged off-chain | Accepted |
| [008](008-doctor-identity-and-authorisation.md) | Each doctor has their own DID and a regulator `PractitionerLicence`; the doctor authorises (passkey + DID proof over a content hash), the hospital issues; two separate QRs | Accepted |
