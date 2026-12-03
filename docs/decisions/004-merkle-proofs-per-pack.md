# 004 · One batch credential + Merkle proof per pack

**Status:** Accepted

**Context.** A batch has thousands of packs; the team quota is 500 credentials. A batch-level QR alone can be copied onto fake packs.

**Decision.** The manufacturer issues one `MedicineBatch` credential whose claims include the Merkle root of all pack serials. Each pack QR carries its serial and a Merkle proof. Sales are recorded per serial, so a copied serial shows "already dispensed elsewhere", and scan patterns flag clones.

**Consequences.** One credential per batch; per-pack uniqueness. The first scan of a copied serial before the genuine pack sells cannot be distinguished; we say so.
