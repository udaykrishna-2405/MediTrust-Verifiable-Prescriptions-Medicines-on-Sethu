# 006 · Strings for claim values

**Status:** Accepted, revisit after open question 4

**Context.** The console schema builder confirms Text and enum field types only.

**Decision.** Numbers, dates and money are decimal or `YYYY-MM-DD` strings; lists of strings are comma-separated; lists of objects are JSON-encoded strings (rules in `docs/06` §1). `packages/shared` provides encode/decode helpers.

**Consequences.** Works with the confirmed builder. If richer types are confirmed, we switch in a contract PR before P2.
