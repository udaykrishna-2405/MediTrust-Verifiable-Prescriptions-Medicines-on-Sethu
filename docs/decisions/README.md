# Architecture decision records

Short notes on why we chose what we chose. New decision → new file `NNN-title.md` via PR.

| # | Decision | Status |
| --- | --- | --- |
| [001](001-platform-held-holder-keys-v1.md) | v1 uses Setu platform-held holder keys; self-custody is v2 | Accepted |
| [002](002-refill-counter-plus-revocation.md) | Refill counter in our DB, revocation bit when it reaches zero | Accepted |
| [003](003-presentation-broker.md) | Presentations go through a backend broker, QR carries only a request id | Accepted |
| [004](004-merkle-proofs-per-pack.md) | One batch credential + Merkle proof per pack, not one credential per pack | Accepted |
| [005](005-hospital-as-issuer.md) | Hospitals and clinics are issuers; doctors hold licences | Accepted |
| [006](006-strings-for-claim-values.md) | Encode numbers, dates and lists as strings in claims | Accepted (revisit after open question 4) |
