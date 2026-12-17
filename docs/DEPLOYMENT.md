# Deployment

## Public reviewer

The [live reviewer](https://telldue.pages.dev/) serves the allowlisted `dist-reviewer/` build over HTTPS on Cloudflare Pages Free via Direct Upload. Build it with `npm run build:reviewer`. The site verifies historical and imported evidence entirely in the browser. The distribution contains the approved historical bundle and static assets. It has no API, agreement signing or live capture. Cloudflare applies the security headers declared in `_headers`. [Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)

## Private local operator

Run the full application on a trusted local host with a loopback listener and durable SQLite storage. Keep credentials, the signing and capture workflow, and Stage 06 evidence private. Public signing and capture remain disabled while the upstream signing dependency is unresolved. [Security disclosure](SECURITY.md)

The verified build target is a single trusted Node 24 host with durable local storage. The build checks the native binding and historical evidence, then packages server source, browser assets and locked dependencies metadata in dist. Install dependencies and compile the binding on the target machine. Preserve the font license in distributed copies. The macOS arm64 build loads successfully. The SDK also ships a Linux x86-64 shared library. Its operating-system linkage, outbound TLS and WebSocket operation require target-host validation. The native add-on alone is insufficient. Keep its dynamic library and Node ABI compatible.

## Full-application hosting assessment

The full application is blocked for direct Vercel hosting. Functions provide a read-only filesystem and temporary scratch space. The SQLite ledger and its replay protections require persistent storage. A managed transactional datastore or a separate durable operator host would be required. The current HTTP listener and interactive operator also require adaptation. Keep Primus credentials solely on the operator. A public reviewer should need no secrets. [Vercel runtimes](https://vercel.com/docs/functions/runtimes)

The local SDK package is about 40 MB. The function limit is 250 MB uncompressed including dependencies. A phase can take three 95-second SDK calls plus setup and quota checks, which can exceed the Hobby 300-second ceiling. No target Linux function build or execution is certified. [Function limits](https://vercel.com/docs/functions/limitations)

Hobby permits personal or non-commercial use. A genuinely non-commercial demonstration requires confirmation of actual purpose and applicable program terms before publication. Free hosting for the complete service remains unverified. [Vercel terms, section 4](https://vercel.com/legal/terms)

The dependency check replaced a vulnerable transitive WebSocket version with ws 8.23.3. The final npm runtime audit counted 15 low-severity findings in the pinned dependency tree, including the ethers v5 signing stack. Reassess upstream updates before production. The local release has no public identity provider, hosted authorization boundary, managed backups or unattended scheduler. Keep it loopback-only.

Oracle Cloud Always Free is a candidate for a full host. Its AMD x86-64 E2.1.Micro has 1 GB RAM. The home-region allowance is 200 GB combined boot and block storage and five volume backups. Use an explicitly eligible shape, a persistent attached volume for SQLite, restricted permissions, a separate operator service account and owner-only credential provisioning. Bind the backend privately behind HTTPS and a public reviewer boundary. Perform a tested, consistent SQLite backup and restore with replay history before allowing capture. A recovered database must retain proof slots and nonce consumption records to avoid reusing stale state. Capacity varies, and Oracle can reclaim idle instances. Signup may require a card verification hold. No account, capacity, certificate or host was provisioned during this assessment. [Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) · [Free Tier FAQ](https://www.oracle.com/cloud/free/faq/)

The SDK ships an x86-64 Linux ELF library. Its recorded symbols include GLIBC_2.34 and GLIBCXX_3.4.30. Select an Ubuntu x86-64 target with compatible libraries and verify linkage, native compilation under the 1 GB memory limit or a target-compatible prebuilt artifact, Node 24 ABI, outbound HTTPS and WebSocket access. The Ampere Arm shape cannot load that ELF. Native and WASM initialized on the local macOS Node runtime without network or credentials. Linux compatibility, WASM live behavior, load and unattended recovery remain unvalidated. Both backends share the same JavaScript private signing wrapper.

Vercel scratch storage cannot hold the operator ledger, and Hobby usage must stay within its personal or non-commercial restrictions. GitHub Pages also restricts use for running an online business or commercial SaaS. These constraints differ from publishing source code on GitHub. [Vercel runtimes](https://vercel.com/docs/functions/runtimes) · [Vercel terms](https://vercel.com/legal/terms) · [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
