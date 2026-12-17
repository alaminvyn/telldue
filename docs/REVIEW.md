# Independent evidence review

Open **Verify a bundle** and select a downloaded JSON bundle. The static reviewer verifies imports in the browser. The full local app verifies imports on its loopback server in memory. For offline verification, run the command below from a checkout with dependencies installed.

```sh
node src/review.cjs public/historical.json
```

Replace the final path with an exported bundle. Exit code 0 indicates a valid complete decision, including a verified shortfall. An incomplete or invalid package exits with code 1. The CLI needs neither a wallet nor Primus credentials.

The [historical bundle](../public/historical.json) contains the unchanged signed attestation objects from six test captures and the original manifest. Its SHA-256 manifest digest is 38ea68af4a0653fef879b8f426f0e813f8a76ff6cbe15805d09a7e984022de84. Only this pinned historical manifest is exempt from participant signatures. Its participants were fictional. The approved Primus signer for these captures is 0x5Ed3176045F68617B0958a61ac1868875C98C14d. Check these trust anchors independently before use.

1. Inspect the SHA-256 of the recursively key-sorted, compact UTF-8 manifest. Arrays preserve order. New v2 agreements specify three ordered posts, two distinct public keys, a revision, threshold and timing. The v2 schema fixes the source, counters and formula. Confirm both P-256 public keys directly with the parties.
2. For each proof, inspect the raw request and extraction rules in the post detail. Confirm the exact URI, content identifier, author DID and two nonnegative integer counts. The signed context binds the manifest digest, full post identity, phase, nonce and expiry. The verifier reconstructs the Keccak digest from the original signed strings and recovers the signer without starting the SDK.
3. Check one unique proof per post per phase. Verify timestamp membership in each inclusive-start, exclusive-end window and the maximum spread. Subtract each opening integer total from its closing total. Sum all three differences, retaining decreases. At or above the threshold yields completed. A lower value yields shortfall. Missing or invalid evidence is unresolved.
4. The opening and closing totals were both 17,666. Net 0 against a target of +1 produces Shortfall. Inspect the signed counts in the [live evidence reviewer](https://telldue.pages.dev/#exercise).

The portable reviewer checks uniqueness within one file. A valid file can be reviewed repeatedly. External business processes must avoid applying the same decision twice.
