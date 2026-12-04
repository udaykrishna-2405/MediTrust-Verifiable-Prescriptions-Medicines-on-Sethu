# 007 · Issuer-only revocation, with reasons off-chain

**Status:** Accepted — amended by [009](009-four-triangles.md): `AuthorisedStockist`, bills, affiliations, the ban list and the review queue are dropped. The rule stands: government revokes licences, hospital revokes prescriptions, manufacturer revokes batches.

**Context.** Sethu lets only the issuer flip a credential's revocation bit. The team wanted manufacturers to be able to stop a pharmacy, and the government to keep control of licences.

**Decision.** Every issuer revokes only what it issued (matrix in `docs/11-revocation.md`). The government revokes `PharmacyLicence`. Manufacturers get their own revocable credential, `AuthorisedStockist`, plus their `MedicineBatch` credentials (recalls, discontinued formulations). Hospitals revoke prescriptions, doctor affiliations and bills. Non-issuers file reports to the regulator's review queue. Reason codes and text live in our `revocations` log; batch reasons are public, licence/stockist/affiliation reasons restricted.

**Consequences.** No conflict of interest (a manufacturer cannot cut off a pharmacy's licence). A pharmacy needs both a licence and a stockist credential to sell a brand. Reasons are not on Sethu, so the log is a trusted MediTrust component, protected by the audit hash chain.
