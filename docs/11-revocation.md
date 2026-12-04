# 11 · Revocation: who can revoke what, and why

**Only the issuer of a credential can revoke it (Sethu: the issuer flips its own credential's
revocation bit, 0 → 1). The government revokes doctor and pharmacy licences, the hospital revokes
prescriptions, the manufacturer revokes batches.** Everyone else files a report.

## 1. Revocation matrix

| Issuer | Credential it issues | It revokes when… (reason code) | Effect once revoked |
| --- | --- | --- | --- |
| **Government** (demo regulator) | `PractitionerLicence` (T1) | `licence_suspended`, `removed_from_register`, `not_renewed`, `issued_in_error` | Doctor cannot get any prescription issued; Doctor Identity QR turns red; hospitals that list the doctor are alerted; that doctor's earlier H1/X prescriptions are blocked at the counter, others need a logged pharmacist review |
| **Government** (demo regulator) | `PharmacyLicence` (T2) | `licence_suspended`, `licence_cancelled` | Vaults refuse to present to that pharmacy, so it cannot dispense through MediTrust |
| **Hospital** | `Prescription` (T3) | `used_up` (refill counter hit zero), `cancelled_by_doctor`, `issued_in_error` | Every pharmacy's verification fails; the Prescription QR page shows "used up" or "cancelled" |
| Hospital | `Prescription` "valid until" | — expires automatically, no revocation needed | Verification fails after that day (UTC) |
| **Manufacturer** | `MedicineBatch` (T4) | `quality_recall`, `formulation_discontinued` | Pack scans fail everywhere; vaults holding that batch alert; pharmacies cannot sell it |

Not credentials, so not revoked on Sethu:
- **Hospital prescriber list** — the hospital removes a doctor who leaves; new prescriptions stop at once.
- **Passkey binding** — the hospital or the doctor removes a lost phone's passkey.

What an issuer **cannot** do: a manufacturer cannot revoke a pharmacy's licence, a hospital cannot
revoke a doctor's licence or recall a batch, and the government cannot revoke a prescription or a
batch. They file a **report** instead (§4), and the issuer of that credential decides.

## 2. Why the government does not issue (or revoke) everything

If the government issued prescriptions and batches, only the government could revoke them. A
recall or a cancelled prescription would then wait for a government action, and the government
would vouch for facts it never saw. Keeping each issuer responsible for its own fact keeps
revocation fast: the manufacturer recalls in minutes, the hospital cancels in one tap
([decision 009](decisions/009-four-triangles.md)).

## 3. Reasons live off-chain

A Sethu revocation is a single bit and carries no reason. MediTrust stores each reason in its
revocation log (`revocations` table), hash-chained in the audit log:

| Field | Example |
| --- | --- |
| `credential_id` | `urn:uuid:…` |
| `schema_id` | `mt-batch-v1` |
| `issuer_did` | PharmaCo's DID |
| `reason_code` | `formulation_discontinued` |
| `reason_text` | "Old composition replaced by v2-2026; return stock to distributor" |
| `visibility` | `public` (batches) or `restricted` (licences, prescriptions) |
| `revoked_at` | ledger time of the revocation |

- **Public:** batch recalls and discontinuations — patients need the reason in their alert. A
  licence's *status* (active / suspended) is public on the Doctor Identity page; its reason text is not.
- **Restricted:** licence reasons and prescription cancellations — shown only to the regulator and
  the affected party.

## 4. Reports (when you are not the issuer)

| Who reports | About | Goes to | Who can act |
| --- | --- | --- | --- |
| Patient / public | A fake doctor | Regulator alerts | Regulator → `PractitionerLicence` |
| Patient | A pharmacy that sold a revoked batch (with evidence pack) | Regulator alerts | Regulator → `PharmacyLicence` |
| Patient / public / pharmacy | A suspicious pack or batch | Regulator alerts + manufacturer | Manufacturer → `MedicineBatch` |
| Manufacturer | A pharmacy selling fakes or diverting stock | Regulator alerts | Regulator → `PharmacyLicence` |

## 5. Old-formulation and recalled stock

1. Manufacturer revokes the batch credential with `formulation_discontinued` (or `quality_recall`)
   and deactivates the batch DID.
2. The pharmacy counter blocks the sale (`PACK_RECALLED`); the "Return to manufacturer" list shows the stock.
3. Vaults holding dispense records with that batch alert the patient with the public reason.
4. Liability starts at the ledger's revocation time, not before: stock bought before a recall is
   not the pharmacy's fault.

## 6. Evidence pack (patient)

If a pharmacy sells a revoked batch through MediTrust, the patient's vault exports an evidence pack:

| Part | Proves |
| --- | --- |
| Dispense record (pharmacy, batch numbers, `dispensedAt`, `recordHash`) | The sale and its time; `recordHash` is in the backend's hash-chained audit log |
| Batch credential status + revocation time from the ledger | The batch was revoked before the sale |
| Revocation reason (public) | Why it was revoked |
| Pack verification result | The pack is part of that batch |

The pack is a JSON file anyone can re-check, attached to a "Report pharmacy" and usable in a
complaint to the drug controller or a consumer forum. MediTrust provides evidence; it does not
decide legal liability. A signed receipt credential from the pharmacy would make this stronger; it
was dropped to keep the build light and can return as a stretch goal.

## 7. Reinstatement

A revoked credential stays revoked. To restore trust (licence reinstated), the issuer issues a
**new** credential. The old one remains revoked as history.
