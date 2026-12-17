# Telldue

**Verified performance. Clear obligations.**

Telldue measures three public Bluesky deliverables twice. Both participants approve a target and a pair of measurement windows. Reviewers can check the signatures, compare counters and reproduce the decision from a portable file.

![Telldue desktop](docs/desktop.png)

## Static reviewer

[Live reviewer](https://telldue.pages.dev/) · [Verified historical result](https://telldue.pages.dev/#exercise) · [Download historical evidence JSON](https://telldue.pages.dev/historical.json)

```sh
npm ci
npm run build:reviewer
npm run test:reviewer
```

Serve `dist-reviewer/` over HTTPS or loopback HTTP. It includes the historical six-proof bundle and verifies JSON imports entirely in the browser. The static build has no agreement editing, access to live campaigns, private keys, or capture routes. Its public verifier and the local Node verifier share the same campaign validation and reconciliation rules. Keep the local operator, its database and credentials on a trusted private host.

[Desktop reviewer](docs/static-reviewer-desktop.png) · [Mobile reviewer](docs/static-reviewer-mobile.png)

## Local setup

Use Node 24 with npm, a platform C++ toolchain and matching Node headers. The verified development platform is macOS arm64 with Node 24.24.0. Run from the project root.

```sh
npm ci
npm rebuild @primuslabs/zktls-core-sdk
npm test
npm run build
npm start
```

The preview uses [127.0.0.1:4173](http://127.0.0.1:4173). If npm requests lifecycle script approval, review the pinned SDK native build before enabling it. The local operator needs an owner-readable, ignored .env.local with PRIMUS_APP_ID and PRIMUS_APP_SECRET. Browsing, reviewing, signing and testing work without this file. Keep the directory private. Only serve the public asset directory through the application.

## Review or agree

- Open **Explore evidence** for the historical test campaign. Its six genuine Primus signatures yield zero net engagement against a target of one. The participants were fictional.
- To test signing, use two browser profiles on the same machine. Each profile has its own signing key. The creator copies the public key from Campaigns. The sponsor enters that key and confirms the key fingerprints with the creator over a separate channel.
- In **New campaign**, enter a name, participant labels, three DID-based post AT URIs, a positive integer goal, and two future times. Each phase has a five-minute window with a two-minute maximum capture spread. Save the draft and request confirmations. Share its local review link with the second profile. Each participant checks the terms and signs. Refresh to see the other signature.
- Revisions clear both signatures. The first capture reservation locks the agreement. Running the server never initiates captures. Only a separately authorized local operator can start a phase. The operator entry is src/operator.cjs with campaign UUID and opening or closing as arguments. Confirm the displayed digest against the agreement and review account eligibility before approving any live work. Each phase can use up to three attempts.
- Refresh the campaign after capture. Open the decision to inspect proofs or download the JSON. For a stopped run preserve the database and seek a review before starting a fresh campaign. A reserved slot is deliberately never retried.

[Independent review](docs/REVIEW.md) · [Architecture](docs/ARCHITECTURE.md) · [Security](docs/SECURITY.md) · [Validation report](docs/TESTING.md) · [Hosting](docs/DEPLOYMENT.md)

The original two-sided T mark is available as [editable SVG](public/logo.svg), [transparent PNG](public/logo.png), [light](public/logo-light.svg), [dark](public/logo-dark.svg) and [wordmark](public/wordmark.svg). The interface uses Manrope with ink, warm white and indigo. [Font license](docs/Manrope-license.txt) · [Social preview](public/social.png)
