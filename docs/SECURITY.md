# Architecture and trust boundaries

The loopback Node HTTP server serves a static interface and exact JSON routes. It resolves one fixed Bluesky AppView GET per public AT URI. Host and Origin checks, JSON-only writes, rate and size limits, request timeout, disabled redirects for public lookups, escaped rendering and a self-only content security policy constrain the local interface. Draft creation and editing resolve public metadata. Capture independently checks the signed fields against the approved identities.

The agreement passes through DRAFT, AGREEMENT_PENDING, AGREED, OPENING_CAPTURE, ACTIVE, CLOSING_CAPTURE and RECONCILED. EXPIRED covers missed starts and UNRESOLVED covers failed or incomplete measurements. The browser stores an opaque draft editing capability and holds its non-extractable WebCrypto private key in IndexedDB. The server stores a SHA-256 hash of the capability. A campaign UUID in a link grants read access to that record. Protect links and the browser profile. Browser storage loss can require a new agreement.

Each browser signs the UTF-8 string formed by joining telldue.agree.v2, role and manifest digest with vertical bars using ECDSA P-256 and SHA-256. Distinct keys identify independent signing capabilities. Verify ownership separately. A person could operate both browsers. Signatures alone cannot establish legal authority, control of a post or a trusted consent time.

## Operator and persistence

Only a trusted local machine user should have filesystem or terminal access. The operator uses a separate process with discarded SDK output, an interactive digest prompt, native Primus 0.3.9, Proxy-TLS and a preflight trial quote. The worker is private to this OS trust boundary. It suppresses optional SDK diagnostic events and exports only allowlisted proof fields. The web server has no attestation operation. Verify billing terms independently. Never grant an untrusted user local execution access.

SQLite uses WAL, synchronous FULL and immediate transactions. A campaign-phase-index primary key and unique nonce reserve each slot before external execution. A separate atomic transaction checks the reserved nonce, signer, request, identity, extraction rules, receipt timing and spread, consumes the slot with a unique proof digest, and saves the verified data and final decision together. Replays cannot change a final decision. A crash during external work can strand a reservation. Preserve it to prevent duplicate spending. Back up private state using a consistent SQLite backup with the database offline or via its backup API. Protect against rollback and host compromise.

The attestor is trusted. An attested timestamp is checked against local time and the agreement schedule. It cannot prove independent wall-clock accuracy or cache freshness. Public AppView counts may lag. The result neither attributes interactions to a campaign nor certifies organic engagement. Review decisions manually. The application never transfers money or adjudicates disputes.

## Operator signing dependency

Telldue pins Primus Core SDK 0.3.9. Its normal request path hashes the serialized request with Keccak-256, then uses ethers v5 Wallet.signMessage to apply EIP-191 to the UTF-8 hex digest string. Ethers v5 routes the resulting digest to elliptic's private secp256k1 signing function. The leading-zero nonce truncation in GHSA-848j-6mx2-7j84 affects that function. The advisory identifies no patched elliptic release. The local Node verifier also loads elliptic, through recoverAddress and recoverPubKey. Recovery does not generate a signing nonce. The two participant approvals use browser Web Crypto and Node crypto for P-256 ECDSA, a separate path. [Advisory](https://github.com/advisories/GHSA-848j-6mx2-7j84)

Keep signing and capture on the trusted local operator. Never publish an app credential, expose a remote signing endpoint, or grant a public reviewer permission to trigger capture. Integrated validation found no evidence of key exposure.

The SDK accepts serialized pre-signed requests. An isolated ethers 6.17.0 test matched the original EIP-191 secp256k1 signatures in all 16 synthetic vectors and passed offline SDK envelope parsing. Vendor support and live operation remain unverified. The operator still uses the pinned signer. Confirm vendor support and validate native end-to-end behavior before any replacement. [SDK source](https://github.com/primus-labs/zktls-core-sdk/blob/main/src/index.ts) · [Ethers message signing documentation](https://docs.ethers.org/v6/single-page/)

## Public reviewer boundary

The static reviewer uses public secp256k1 recovery, SHA-256, Keccak-256 and P-256 Web Crypto verification. It never handles a Primus private key or runs an operator. The local downstream use of elliptic for request signing remains restricted as described above. The browser verifies only the supplied bundle and does not provide global replay tracking across independent reviewers.
