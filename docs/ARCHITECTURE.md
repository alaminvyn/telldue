# Architecture

The public reviewer reads an embedded historical bundle or a user-selected JSON file. It verifies the pinned Primus signer against the exact request, five extracted fields, signed manifest context and capture windows. For new-format bundles, it also checks both participant approvals using Web Crypto. The historical manifest and fictional participants are identified by a pinned manifest digest. The reviewer only returns a final decision with six valid, unique proof slots. See [independent review](REVIEW.md).

The local app adds an agreement builder, persistent SQLite campaign state and a separately invoked operator. The operator authorizes a phase against the agreed manifest digest and makes one Primus request per post. The operator reserves a slot and its nonce before a request. Proof acceptance records the proof digest transactionally. The browser reviewer and local verifier share the evidence rules. They use platform-specific cryptographic primitives.

The Cloudflare Pages build is the allowlisted `dist-reviewer/` output of `npm run build:reviewer`. It serves files only. Imported files stay in the browser. Neither the output nor the reviewer requires a server endpoint, operator credentials or a signing account. Do not expose the local application as part of the static deployment. [Hosting assessment](DEPLOYMENT.md) · [Security disclosure](SECURITY.md)
