# 11 · Revocation: who can revoke what, and why

**Every issuer can revoke only what it issued (Setu: the issuer flips its own credential's
revocation bit, 0 → 1). The government revokes pharmacy and practitioner licences; hospitals
revoke prescriptions and doctor affiliations; manufacturers revoke batches and stockist authorisations; pharmacies revoke receipts.**

## 1. Revocation matrix

| Issuer | Credential it issues | It revokes when… (reason code) | Effect once revoked |
| --- | --- | --- | --- |
| **Health Regulator (government)** | `PharmacyLicence` | `licence_suspended`, `licence_cancelled` | Vaults refuse to present to that pharmacy; it cannot dispense anything |
| Health Regulator (demo: seeded mock) | `PractitionerLicence` (T7) | `licence_suspended`, `removed_from_register`, `not_renewed`, `issued_in_error` | Doctor cannot authorise any prescription at any hospital; Doctor Identity QR turns red; hospitals with an active affiliation are alerted; that doctor's earlier H1/X prescriptions are blocked at the counter, others need pharmacist review |
| Health Regulator | Banned-formulation list (signed list, not a credential) | `regulatory_ban` | Packs of that generic + strength fail at every counter, from every manufacturer |
| **Hospital** | `Prescription` | `used_up` (refill counter hit zero), `cancelled_by_doctor`, `issued_in_error` | Any pharmacy's verification fails |
| Hospital | (time-bound) `Prescription` "valid until" | — expires automatically, no revocation needed | Verification fails after that day (UTC) |
| Hospital | `DoctorAffiliation` (T6) | `doctor_left`, `prescribing_withdrawn`, `doctor_suspended_by_hospital` | Doctor can no longer authorise prescriptions for that hospital; the affiliation disappears from their Doctor Identity page. Their licence and other hospitals' affiliations are unaffected |
| Hospital | `MedicalBill` | `bill_cancelled`, `refunded` | Insurer / employer claims fail |
| **Manufacturer** | `MedicineBatch` | `quality_recall`, `formulation_discontinued`, `regulatory_ban` | Pack scans fail everywhere; vaults holding that batch alert; pharmacies cannot sell it |
| Manufacturer | `AuthorisedStockist` | `agreement_ended`, `diversion_suspected`, `counterfeit_suspected`, `non_compliance` | That pharmacy can no longer receive or sell this manufacturer's products; regulator is alerted |
| **Pharmacy** | `MedicalBill` (sale receipt) | `refunded`, `bill_cancelled` | Receipt no longer valid for claims |

What an issuer **cannot** do: a manufacturer cannot revoke a pharmacy's government licence, a
hospital cannot revoke a doctor's practitioner licence (only its own affiliation), and a hospital
cannot recall a batch. They file a signed **report** instead (§4), and the issuer of that
credential decides.

## 2. Two layers of trust between manufacturer and pharmacy

| Layer | Issued by | Question it answers | Revoked by |
| --- | --- | --- | --- |
| `PharmacyLicence` | Government | May this pharmacy sell medicines at all? | Government only |
| `AuthorisedStockist` | Each manufacturer | Does *this manufacturer* trust this pharmacy to sell *its* products? | That manufacturer only |

A pharmacy needs **both** to sell a manufacturer's product through MediTrust. Losing a stockist
credential is a commercial decision by one manufacturer; it does not stop the pharmacy selling
other brands. Losing the licence stops everything.

## 3. Reasons live off-chain

A Setu revocation is a single bit and carries no reason. MediTrust stores each reason in its
revocation log (`revocations` table), hash-chained in the audit log:

| Field | Example |
| --- | --- |
| `credential_id` | `urn:uuid:…` |
| `schema_id` | `mt-batch-v1` |
| `issuer_did` | PharmaCo's DID |
| `reason_code` | `formulation_discontinued` |
| `reason_text` | "Old composition replaced by v2-2026; return stock to distributor" |
| `visibility` | `public` (batches, bans) or `restricted` (licences, stockists, affiliations) |
| `revoked_at` | ledger time of the revocation |

- **Public:** batch recalls and bans — patients need the reason in their alert.
- **Restricted:** licence suspensions, stockist terminations, doctor affiliation revocations —
  shown only to the regulator and the affected party, because they can be sensitive or contested.

## 4. Reports (when you are not the issuer)

| Who reports | About | Goes to | Who can act |
| --- | --- | --- | --- |
| Manufacturer | A pharmacy (diversion, fakes) | Regulator review queue | Regulator → `PharmacyLicence` |
| Patient | A pharmacy that sold a revoked batch (with evidence pack) | Regulator review queue | Regulator |
| Patient / public | A fake doctor or pack | Regulator alerts | Hospital / regulator |
| Pharmacy | A suspicious batch | Manufacturer + regulator | Manufacturer → `MedicineBatch` |

## 5. Old-formulation and recalled stock

1. Manufacturer revokes the batch credential with `formulation_discontinued` (or `quality_recall`)
   and deactivates the batch DID.
2. The pharmacy counter blocks the sale (`PACK_RECALLED`). The pharmacy's "Return to manufacturer"
   list shows the stock; returns are recorded so stock-vs-sales does not flag the pharmacy.
3. Vaults holding receipts with that batch alert the patient.
4. Liability starts at the ledger's revocation time, not before: stock bought before a recall is
   not the pharmacy's fault.

## 6. Evidence pack (patient)

If a pharmacy sells a revoked batch through MediTrust, the patient's vault exports an evidence pack:

| Part | Proves |
| --- | --- |
| Pharmacy's signed `MedicalBill` receipt (batch numbers, `issued_at`) | The pharmacy made the sale and when — it cannot deny its own signature |
| Batch credential status + revocation time from the ledger | The batch was revoked before the sale |
| Revocation reason (public) | Why it was revoked |
| Pack verification result | The pack is part of that batch |

The pack is a JSON file anyone can re-verify, attached to a "Report pharmacy" to the regulator and
usable in a complaint to the drug controller or a consumer forum. MediTrust provides evidence; it
does not decide legal liability. Sales made for cash outside MediTrust produce no signed receipt —
the patient's scan still shows "Recalled" and the report still records where it was bought.

## 7. Reinstatement

A revoked credential stays revoked. To restore trust (licence reinstated, agreement renewed), the
issuer issues a **new** credential. The old one remains revoked as history.
