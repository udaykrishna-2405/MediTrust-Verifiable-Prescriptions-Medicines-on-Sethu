# 10 · Submission text

## Registration form (description limit 500 characters)

**Project title:** MediTrust: Verifiable Doctors, Prescriptions, Lab Reports and Medicines on Sethu

**Project description (≤ 500 characters):**

MediTrust uses Sethu DIDs and verifiable credentials to stop fake doctors, reused prescriptions, edited lab reports and recalled medicine. The government licenses doctors, labs, pharmacies and makers; doctors sign orders from their own DID; patients hold them in a phone vault and share only what each verifier needs, never the diagnosis. Orders get used up, batches are tracked to the pharmacy, and recalls reach patients via their receipts. No personal data on-chain.

## Long version (about 380 words)

**Problem.** India's medicine trust chain runs on paper and PDFs nobody can check at the moment of
use. Codeine syrup is "sold" on forged records, fake doctors work with stamps bearing real doctors'
names, one prescription is photocopied for many pharmacies, lab reports are editable files, and a
recall reaches distributors, not the family that bought the bottle.

**Gap.** Each fact exists in one silo — the council, the doctor, the lab, the manufacturer — but the
next person in the chain cannot check it instantly, privately, or know that it has been used up or withdrawn.

**Solution.** MediTrust connects them on Sethu with five credentials and one rule: whoever can
vouch for a fact issues it.

0. **Health ID.** The government gives each patient a health ID card on their own DID. Before writing
   anything, the doctor scans the patient's My ID QR and the patient shares age band, gender and blood
   group — never the emergency contact.
1. **Licences.** The government (a seeded demo regulator) licenses doctors, labs, pharmacies and
   manufacturers on their own DIDs, and can suspend, reinstate or revoke them. A permanent Doctor
   Identity QR shows the live licence; "Confirm in person" needs the real doctor to approve a matching code.
2. **Doctor orders.** The doctor issues each prescription or test order from their own DID after
   approving its exact content (a server-sealed approval). The patient presents it, bound to one licensed
   verifier and a fresh nonce: the pharmacy sees the drug, the lab sees the tests, nobody sees the
   diagnosis. A fill counter ("10 tablets, max 5 per visit") ends in revocation, so copies fail everywhere.
3. **Results and receipts.** Labs issue signed reports; pharmacies issue receipts listing batch
   numbers. The patient shares a report with the doctor, the bill with an insurer, only the amount
   with an employer.
4. **Medicine batches.** Each batch is a Sethu asset with a Merkle root over every pack serial; the
   manufacturer checks the pharmacy's licence, then transfers it with a batch credential and a signed
   GST invoice; the pharmacy re-checks the maker's licence on every stock read. Copied pack QRs are
   detected. A recall revokes the batch: counters block the sale, and each patient's vault finds the
   batch on its own receipts and raises an alert — no patient list in the supply chain.

**Innovation.** Health-ID-gated orders, use-able-up prescriptions, sealed doctor approvals over content hashes, purpose-based selective
disclosure, reversible suspension, and patient-side recall matching, all on one identity layer.

Only issuers revoke. No personal data goes on-chain: Sethu holds DIDs, schemas, approvals, status
and asset hashes; encrypted files sit off-chain; raw data stays in the patient's vault.
