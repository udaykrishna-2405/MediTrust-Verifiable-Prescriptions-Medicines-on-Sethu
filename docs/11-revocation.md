# 11 · Revoke, suspend, reinstate: who, when and why

**Only the issuer of a credential can change its status on Sethu.** Revocation is permanent
(`POST /v1/credentials/{id}/revoke`); suspension is reversible (`/suspend`, then `/reinstate`).
Everyone else files a report.

## 1. Matrix

| Issuer | Credential | Revoke when… | Suspend when… | Effect |
| --- | --- | --- | --- | --- |
| **Government** (demo regulator) | Licence (T1) | `removed_from_register`, `licence_cancelled`, `issued_in_error` | `under_inquiry`, `renewal_pending` | Doctor: cannot issue orders; Doctor QR turns amber/red; earlier H1/X orders blocked, others need pharmacist review. Lab / pharmacy: vaults refuse to share, manufacturer cannot dispatch. Manufacturer: cannot create or dispatch batches |
| **Doctor** (own DID) | Order (T2) | `cancelled_by_doctor`, `issued_in_error`; `used_up` (backend, when the fill counter reaches 0) | — | Every pharmacy and lab fails it; the Order QR page shows "used up" / "cancelled" |
| — | Order "valid until" | expires automatically | — | Fails after that day (Sethu `validity_period`) |
| **Lab / pharmacy** | Record (T3) | `wrong_result_withdrawn`, `refunded`, `issued_in_error` | `under_review` | Doctor, insurer, employer see it as revoked / suspended |
| **Manufacturer** | Batch (T4) | `quality_recall`, `formulation_discontinued` | `quality_hold` | Pack scans fail; pharmacy return list; vault alert for receipts listing the batch |

Not credentials, so not on Sethu: a doctor's sessions (signed out everywhere if a phone is lost) and
the fill counter itself.

What an issuer **cannot** do: a manufacturer cannot touch a pharmacy licence, a doctor cannot recall
a batch, the government cannot cancel an order. They file a **report** (§4) and the issuer decides.

## 2. Why not let the government do everything

Only the issuer can change a credential's status. If the government issued orders and batches, a
recall or a cancelled order would wait for a government action, and the government would vouch for
facts it never saw. Each issuer owning its own fact keeps status changes fast
([decision 010](decisions/010-light-four-triangles.md)).

## 3. Reasons live off-chain

Sethu stores the status, not the reason. Our `status_changes` table (hash-chained in the audit log)
stores each action: credential id, schema id, issuer DID, `revoked | suspended | reinstated`, reason
code, reason text, visibility, time.

- **Public:** batch recalls, holds and discontinuations — patients need the reason in their alert.
  A licence's *status* is public on the Doctor QR page; its reason text is not.
- **Restricted:** licence reasons, order cancellations, record withdrawals — regulator and the affected party only.

## 4. Reports

| Who reports | About | Who can act |
| --- | --- | --- |
| Patient / public | A fake doctor | Regulator → licence |
| Patient | A pharmacy that sold a recalled batch (evidence pack) | Regulator → licence |
| Patient | A lab report that looks wrong | The lab → record; regulator → lab licence |
| Anyone | A suspicious pack | Manufacturer → batch; regulator alert |
| Manufacturer | A pharmacy diverting stock | Regulator → licence |

## 5. Recall flow

1. PharmaCo recalls PX22 → the backend revokes every PX22 dispatch credential (hold = suspend).
2. Counters block the sale (`PACK_RECALLED` / `PACK_ON_HOLD`); the return list shows the stock.
3. Each vault matches `batch_nos` on its receipts → alert with the public reason.
4. Liability starts at the Sethu status-change time: stock sold before the recall is not the pharmacy's fault.

## 6. Evidence pack (patient)

If a pharmacy sells a recalled batch, the vault exports: the **receipt credential** (signed by the
pharmacy, with batch numbers and time), the batch's status-change time and public reason, and the
pack verification result. Anyone can re-verify it; it is attached to "Report pharmacy". MediTrust
provides evidence; it does not decide legal liability.

## 7. Reinstatement

Suspended credentials can be reinstated by their issuer (`POST …/reinstate`, logged with a note).
A revoked credential stays revoked; restoring trust then means issuing a **new** credential.
