# Local validation report

The Node 24 suite passed 16 tests. Run npm test for the offline checks.

- The historical six-proof bundle verified against the production signer. Altered counters, missing and negative counts, wrong signature, request, selector, identity, time and context failed verification.
- Replay, excessive spread and incomplete evidence tests passed. Synthetic counters exercise completed. Genuine historical evidence exercises shortfall.
- Two independent browser-equivalent keys approved an agreement. Unauthorized edits failed, changing terms cleared approvals, stale signatures failed and SQLite retained state after reopening.
- Two worker threads competed for one slot. Exactly one reservation succeeded. A rejected proof rolled back. An isolated fixture verifier with a one-use test signer exercised six slots, competing submissions and an immutable final outcome across restart. The production verifier rejected those fixture signatures.
- The public asset check excluded credential markers. The native macOS add-on loaded during npm run build.

Run npm run test:ui with the local preview and Chrome installed. Headless Chrome passed 1440×960 and 390×844 checks for navigation, reduced motion, active animation, keyboard focus, basic labels, horizontal overflow, valid and invalid import, proof review and the agreement builder. These are spot checks. Full assistive technology and cross-browser coverage remain open.

Run npm run test:agreement for the disposable SQLite test with public HTTPS lookups. Two fresh Chrome profiles reached AGREED with separate signatures. The HTTP capture request returned 403. No new live proof was requested in development. The integrated operator still requires separately authorized live validation.

[Desktop](desktop.png) · [Mobile](mobile.png) · [Desktop review](desktop-review.png) · [Mobile review](mobile-review.png)
