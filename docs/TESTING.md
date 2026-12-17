# Local validation report

Run `npm test` for the Node 24 offline checks, including landing-card regressions for completed, shortfall, incomplete and invalid evidence.

- The historical six-proof bundle verified against the production signer. Altered counters, missing and negative counts, wrong signature, request, selector, identity, time and context failed verification.
- Replay, excessive spread and incomplete evidence tests passed. Synthetic counters exercise completed. Genuine historical evidence exercises shortfall.
- Two independent browser-equivalent keys approved an agreement. Unauthorized edits failed, changing terms cleared approvals, stale signatures failed and SQLite retained state after reopening.
- Two worker threads competed for one slot. Exactly one reservation succeeded. A rejected proof rolled back. An isolated fixture verifier with a one-use test signer exercised six slots, competing submissions and an immutable final outcome across restart. The production verifier rejected those fixture signatures.
- The public asset check excluded credential markers. The native macOS add-on loaded during npm run build.

Run npm run test:ui with the local preview and Chrome installed. Headless Chrome passed 1440×960 and 390×844 checks for navigation, reduced motion, active animation, keyboard focus, basic labels, horizontal overflow, valid and invalid import, proof review and the agreement builder. These are spot checks. Full assistive technology and cross-browser coverage remain open.

Run npm run test:agreement for the disposable SQLite test with public HTTPS lookups. Two fresh Chrome profiles reached AGREED with separate signatures. The HTTP capture request returned 403. This disposable test performs no capture.

[Desktop](desktop.png) · [Mobile](mobile.png) · [Desktop review](desktop-review.png) · [Mobile review](mobile-review.png)

## Integrated local validation

Stage 06 used two separate browser signing identities and the private operator to capture three genuine opening and three genuine closing proofs. Independent verification checked both confirmations and all six signed measurements. The campaign reconciled to shortfall with net engagement of 0 against a target of +1. The SQLite ledger retained all six unique slots across a restart and rejected replay. The exported bundle matched stored evidence and verified after reimport in a fresh browser profile. An HTTP capture request returned 403.

Stage 06 evidence remains private. The public reviewer includes the separate [historical test bundle](../public/historical.json).

## Static reviewer validation

Build with `npm run build:reviewer`. Run `npm run test:reviewer` with Chrome installed. The test starts a static-only server and exercises 320, 390 and 1440 pixel layouts, keyboard navigation, proof inspection and JSON import. With the browser offline after the page assets load, valid evidence verifies, tampered and malformed evidence fail, and a five-proof bundle remains unresolved. The historical bundle reproduces shortfall with zero net engagement. This test checks that no API request occurs.

A private export can optionally be provided as a command-line argument. The Stage 06 export matched the Node verifier and rejected a swapped participant confirmation. The export was used locally and is excluded from the repository and static distribution.

[Static desktop screenshot](static-reviewer-desktop.png) · [Static mobile screenshot](static-reviewer-mobile.png)
