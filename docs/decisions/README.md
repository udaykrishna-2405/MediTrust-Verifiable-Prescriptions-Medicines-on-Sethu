# Architecture decision records

Short notes on why we chose what we chose. New decision → new file `NNN-title.md` via PR.

| # | Decision | Status |
| --- | --- | --- |
| [001](001-platform-held-holder-keys-v1.md) | v1 uses Sethu platform-held holder keys; self-custody is v2 | Accepted |
| [002](002-refill-counter-plus-revocation.md) | Refill counter in our DB, revocation bit when it reaches zero | Accepted |
| [003](003-presentation-broker.md) | Presentations go through a backend broker, QR carries only a request id | Accepted |
| [004](004-merkle-proofs-per-pack.md) | One batch credential + Merkle proof per pack, not one credential per pack | Accepted |
| [005](005-hospital-as-issuer.md) | Only hospitals issue prescriptions | Superseded by 010 (the doctor's own DID issues orders) |
| [006](006-strings-for-claim-values.md) | Encode numbers, dates and lists as strings in claims | Superseded by 010 (whole numbers allowed by Sethu) |
| [007](007-issuer-only-revocation.md) | Each issuer revokes only its own credentials; reasons logged off-chain | Accepted (suspension added in 010) |
| [008](008-doctor-identity-and-authorisation.md) | Each doctor has their own DID and a government `PractitionerLicence`; the doctor approves (passkey over a content hash), the hospital issues; two separate QRs | Accepted in part (passkey over content hash kept; hospital issuer dropped in 010) |
| [009](009-four-triangles.md) | Four trust triangles; whoever can vouch for a fact issues it; government = root of trust, not signer of everything | Superseded by 010 |
| [010](010-light-four-triangles.md) | Light four triangles: one licence schema, doctor DID issues orders, lab reports and receipts (T3), manufacturer ships batches to pharmacies as Sethu assets | Accepted |
| [011](011-health-id-invoices-simple-login.md) | T0 health ID verified before every order; manufacturer invoices as records; enforced pharmacy ⇄ manufacturer licence checks; email + password login; encrypted files in Postgres | Accepted |
| [012](012-remove-passkeys.md) | Passkeys removed everywhere: one-step email + password sign-in; the doctor's order approval is a signed-in confirmation of the content hash, sealed by the backend (HMAC) | Accepted |
| [013](013-production-wording-bulk-licences.md) | No “demo” wording in the product (MT-HID health IDs, TN-HEALTH-REGISTER source, no banner or quick-fill accounts); regulator adds licences singly or in bulk from Excel; reinstatements raise alerts | Accepted |
