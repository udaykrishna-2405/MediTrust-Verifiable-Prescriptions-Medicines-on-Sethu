# 001 · v1 uses platform-held holder keys

**Status:** Accepted

**Context.** The lecture's sandbox flow has the holder call `POST /presentations/create`, which signs on the platform. Building a self-custody wallet (`did:key`, SD-JWT + KB-JWT on the phone) is more work and depends on whether `/presentations/verify` accepts off-platform proofs (open question 7).

**Decision.** v1 patients get `did:sethu` holder DIDs; the backend calls `/presentations/create` only after the patient approves in the vault. v2 self-custody is a stretch goal for M2.

**Consequences.** Simple and reliable for the demo. We must state in the pitch that the sandbox operator holds holder keys in v1.
