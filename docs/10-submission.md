# 10 · Submission text (under 500 words)

Paste into the Project Submission Form.

**Project title:** MediTrust: A Setu trust bridge for prescriptions, bills and medicines

**Description:**

India's medicine trust chain still runs on paper. A pharmacist cannot tell whether a prescription, or the licence of the doctor who wrote it, is genuine. One photocopied prescription can be used at many pharmacies, controlled drugs such as codeine syrup are "sold" on forged records, and when a contaminated batch like Coldrif is found, there is no fast way to reach the families who bought it. Patients also over-share: to claim insurance or reimbursement they hand over full bills that reveal every medicine they take.

MediTrust uses Setu's DIDs, verifiable credentials and selective disclosure to connect the regulator, hospitals and clinics, manufacturers, pharmacies and patients through five trust triangles on one shared ledger.

The Health Regulator issues licence credentials to doctors and pharmacies. A hospital issues a prescription credential only after the doctor's licence verifies and the doctor confirms with a passkey, replacing the wet signature and rubber stamp. The patient, whose DID is anchored to a verified phone number, keeps it in a phone vault. At the pharmacy the patient presents it bound to that pharmacy's DID and a fresh nonce, revealing drug, dose and quantity but never the diagnosis. Setu verifies the signature, schema, nonce and revocation bit without contacting the hospital. A refill counter limits dispensing, and when it reaches zero the issuer flips the prescription's revocation bit, so a copy fails everywhere.

Medicines get the same treatment. Each batch has a digital-twin DID and a batch credential from the manufacturer; every pack carries a serial with a Merkle proof to that batch, so copied QR codes are detected. At sale the pharmacy issues a signed receipt recording the batch numbers, which proves where the medicine came from. If a batch is recalled, its revocation bit flips on Setu, every scan fails, and each patient's vault matches its own receipts and raises an alert, without any server learning who bought what.

Bills become credentials too. Hospitals and pharmacies issue bills that the patient discloses selectively: items and diagnosis code to a health insurer, only amount and GSTIN to an employer.

Following Setu's design, no personal data goes on-chain. The ledger holds DIDs, schemas, hashes and revocation bits; encrypted PDFs and photos sit on IPFS; raw data stays in the patient's vault. Patients can also scan a doctor's live licence QR before a consultation.

MediTrust shows that one Setu identity layer can make prescriptions, bills and medicines verifiable, private and recallable: built once, reused across the healthcare chain.
