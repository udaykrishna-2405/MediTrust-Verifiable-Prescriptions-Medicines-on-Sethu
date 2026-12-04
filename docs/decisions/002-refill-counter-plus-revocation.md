# 002 · Refill counter plus revocation bit

**Status:** Accepted

**Context.** A prescription can be dispensed in parts (`max_per_fill` < `quantity_total`). Sethu's revocation is a single bit: valid or revoked. It cannot count.

**Decision.** The backend keeps `quantity_left` per `sha256(rx_id)` with an atomic decrement. When it reaches zero, the issuer's backend flips the credential's revocation bit on Sethu so every verifier, not just ours, rejects it.

**Consequences.** One central component (the counter) holding only hashes and numbers; would be run by the regulator in production. If the sandbox has no revoke endpoint (open question 1), our rules layer rejects used-up prescriptions on its own.
