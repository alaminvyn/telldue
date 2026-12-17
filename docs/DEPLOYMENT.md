# Deployment

## Public reviewer

The [live reviewer](https://telldue.pages.dev/) serves the allowlisted `dist-reviewer/` build over HTTPS on Cloudflare Pages Free via Direct Upload. Build it with `npm run build:reviewer`. The site verifies historical and imported evidence entirely in the browser. The distribution contains the public historical test bundle. It has no API, agreement signing or live capture. Cloudflare applies the security headers declared in `_headers`. [Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)

## Private local operator

Run the full application on a trusted local host with a loopback listener and durable SQLite storage. Keep credentials, signing, live capture, and private campaign evidence on the local host. Public signing and capture remain disabled while the upstream signing dependency is unresolved. [Security disclosure](SECURITY.md)

The verified build target is a single trusted Node 24 host with durable local storage. The build checks the native binding and historical evidence, then packages server source, browser assets and locked dependencies metadata in dist. Install dependencies and compile the binding on the target machine. Preserve the font license in distributed copies. The macOS arm64 build loads successfully. The SDK also ships a Linux x86-64 shared library. Its operating-system linkage, outbound TLS and WebSocket operation require target-host validation. The native add-on alone is insufficient. Keep its dynamic library and Node ABI compatible.

## Hosting constraints

The operator requires durable SQLite storage and private SDK credentials. Vercel's temporary function storage cannot hold the replay ledger. Linux native execution, live WASM execution, unattended operation, and a free full-application deployment remain unvalidated. [Vercel runtimes](https://vercel.com/docs/functions/runtimes)

The pinned dependencies include the unresolved elliptic signing issue. Keep the full application loopback-only and retain a consistent SQLite backup with replay history. [Security disclosure](SECURITY.md)
