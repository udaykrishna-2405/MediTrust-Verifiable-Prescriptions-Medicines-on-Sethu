# 10 · Submission text

## Registration form (description limit 500 characters)

**Project title:** MediTrust: A Setu Trust Bridge for Prescriptions, Bills and Medicines

**Project description (489 characters):**

MediTrust uses Setu DIDs and verifiable credentials to make prescriptions, bills and medicines tamper-proof. Each doctor holds a regulator-issued licence on their own DID and approves every prescription with a passkey; the hospital issues it, and the patient shares it from a phone vault without revealing the diagnosis. Manufacturers sign batches; recalls revoke them on-chain, blocking sales and alerting patients. Each issuer revokes only what it issued. No personal data goes on-chain.

## Long version (about 470 words)

**Project title:** MediTrust: A Setu trust bridge for prescriptions, bills and medicines

**Description:**

India's medicine trust chain still runs on paper. A pharmacist cannot tell whether a prescription is genuine, one photocopy can be used at many pharmacies, controlled drugs such as codeine syrup are "sold" on forged records, and recalled or old-formulation stock stays on shelves. Patients also over-share: to claim insurance or reimbursement they hand over bills that reveal every medicine they take.

MediTrust uses Setu's DIDs, verifiable credentials, selective disclosure and revocation bits to connect the government regulator, hospitals, manufacturers, pharmacies and patients on one shared ledger.

Every doctor has their own DID. The health regulator issues the doctor a practitioner-licence credential (a seeded demo regulator in the hackathon), and each hospital issues an affiliation credential only after verifying that licence. A patient can scan the doctor's permanent identity QR to see the live licence status, and confirm in person with the doctor's passkey. Hospitals remain the prescription issuers: the doctor approves the exact prescription content with a passkey and a DID proof, replacing the wet signature and rubber stamp, and the hospital then issues it. The pharmacy checks the hospital's signature and the doctor's approval of the same content. The patient, whose DID is anchored to a verified phone number, keeps the prescription in a phone vault and presents it bound to that pharmacy's DID and a fresh nonce, revealing drug, dose and quantity but never the diagnosis. Prescriptions are time-bound, and the hospital flips the revocation bit when refills run out or the doctor cancels, so a copy fails everywhere.

To sell a brand, a pharmacy needs two credentials: a licence from the government and an authorised-stockist credential from that manufacturer. Each batch has a digital-twin DID and a signed batch credential; every pack carries a serial with a Merkle proof, so copied QR codes are detected. When a batch is recalled or an old formulation is discontinued, the manufacturer revokes it with a public reason: counters block the sale, and each patient's vault matches its own signed receipts and raises an alert, without any server learning who bought what. If a pharmacy sells revoked stock anyway, the patient's receipt and the ledger's revocation time form tamper-proof evidence for a complaint.

Every issuer revokes only what it issued, with a logged reason: the government revokes pharmacy and practitioner licences, hospitals revoke prescriptions and doctor affiliations, manufacturers revoke batches and stockist authorisations. Anyone else files a report to the regulator.

Bills become credentials too: an insurer sees items and diagnosis code, an employer only the amount and GSTIN.

Following Setu's design, no personal data goes on-chain. The ledger holds DIDs, schemas, hashes and revocation bits; encrypted PDFs sit on IPFS; raw data stays in the patient's vault.

MediTrust shows that one Setu identity layer can make prescriptions, bills and medicines verifiable, private and revocable: built once, reused across the healthcare chain.
