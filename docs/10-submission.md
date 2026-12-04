# 10 · Submission text

## Registration form (description limit 500 characters)

**Project title:** MediTrust: Verifiable Doctors, Prescriptions and Medicines on Sethu

**Project description (497 characters):**

MediTrust uses Sethu DIDs and verifiable credentials to make prescriptions and medicines tamper-proof. The government licenses doctors and pharmacies; hospitals issue prescriptions that the doctor approves with a passkey; manufacturers sign every batch. Patients keep prescriptions in a phone vault and share them only with licensed pharmacies, never the diagnosis. Recalls flip a revocation bit, so counters block sales and patients are warned. Only issuers revoke. No personal data goes on-chain.

## Long version (about 380 words)

**Project title:** MediTrust: Verifiable doctors, prescriptions and medicines on Sethu

**Description:**

India's medicine trust chain still runs on paper. A pharmacist cannot tell whether a doctor or a prescription is genuine, one photocopy can be used at many pharmacies, controlled drugs such as codeine syrup are "sold" on forged records, fake doctors work with stamps bearing real doctors' names, and recalled or old-formulation stock stays on shelves.

MediTrust connects the government, hospitals, doctors, manufacturers, pharmacies and patients on Sethu with four trust triangles and one rule: whoever can vouch for a fact issues it.

1. **Doctor licence.** The government (a seeded demo regulator in the hackathon) issues a licence credential to each doctor's own DID. A patient scans the doctor's permanent identity QR to see the live licence, and can confirm in person with the doctor's passkey.
2. **Pharmacy licence.** The government licenses each pharmacy. A patient's vault shares nothing with an unlicensed shop.
3. **Prescription.** The doctor approves the exact prescription content with a passkey, replacing the wet signature and rubber stamp; the hospital issues it only for licensed doctors on its prescriber list. The patient keeps it in a phone vault anchored to a verified phone number and presents it bound to one pharmacy and a fresh nonce, revealing drug, dose and quantity but never the diagnosis. A refill counter and the revocation bit make a copied prescription fail everywhere.
4. **Medicine batch.** Each batch has a digital-twin DID and a signed batch credential; every pack carries a serial with a Merkle proof, so copied QR codes are detected. When a batch is recalled or an old formulation is discontinued, the manufacturer revokes it with a public reason: counters block the sale and each patient's vault matches its own dispense records and raises an alert.

The government is the root of trust: it licenses doctors and pharmacies and approves which DIDs may issue which credentials. Only the issuer revokes: the government revokes licences, the hospital revokes prescriptions, the manufacturer revokes batches. Verifiers check everything on Sethu without calling the issuer.

Following Sethu's design, no personal data goes on-chain. The ledger holds DIDs, schemas, issuer approvals, hashes and revocation bits; encrypted PDFs sit on IPFS; raw data stays in the patient's vault.

MediTrust shows that one Sethu identity layer can make doctors, prescriptions and medicines verifiable, private and revocable.
