# 003 · Presentation broker

**Status:** Accepted

**Context.** SD-JWT presentations are too large for reliable QR codes, and phones cannot easily push data to a pharmacy laptop directly.

**Decision.** The verifier creates a presentation request on the backend (nonce, audience, purpose, 120 s expiry). Its QR carries only `{rid, api}`. The vault fetches the request, the patient approves, the backend builds and verifies the presentation with Sethu, and the verifier polls for the result.

**Consequences.** Small QRs, one place enforcing the disclosure map, simple polling instead of websockets. The backend briefly handles the presentation (never stores disclosed claims beyond the request result, which is deleted after 24 h).
