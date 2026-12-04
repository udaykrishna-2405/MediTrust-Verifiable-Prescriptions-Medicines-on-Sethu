# 013 · Production wording, bulk licences, reinstatement alerts

**Status:** Accepted (2026-12-05).

1. **No "demo" in the product.** The apps no longer show the demo banner, quick-fill demo accounts,
   "demo regulator" labels or a "demo ledger". Health ID numbers are `MT-HID-xxxx-xxxx`; licences and
   health IDs carry `register_source = TN-HEALTH-REGISTER`. Sethu error messages read `Sethu: …`.
   The sandbox data is still fictional test data: the seeded accounts (README) are for development
   and the walkthrough, and the regulator is still our own Sethu DID, not a real council.
2. **Add licence** replaces "Issue a licence": *Single* (the form) or *Bulk (Excel)*. The bulk flow
   runs in the regulator's browser: template download, `.xlsx` upload (read-excel-file), per-row
   validation (type, DID, duplicates, dates, qualification / address, GSTIN) before anything is sent,
   then one `issueLicence` call per row with a live status, up to 500 rows per file. No new endpoint:
   each row is the same audited call as a single add, and the backend's Sethu client keeps the rate limit.
3. **Reinstatement alerts.** Suspending, revoking *and reinstating* a licence each raise a regulator
   alert (`licence_reinstated` is new) naming the holder and the reason or note.
