// Interactive local operator only. No HTTP entry point or retry.
const fs = require('node:fs')
const { spawnSync } = require('node:child_process')
const { parseEnv } = require('node:util')
const { open } = require('./store.cjs')
const {
  check,
  uuid,
  digest,
  requestFor,
  selectors,
  context,
} = require('./verification.cjs')
const { createInterface } = require('node:readline/promises')
const [id, phase, mode, version] = process.argv.slice(2)
async function operate() {
  check(uuid.test(id) && ['opening', 'closing'].includes(phase))
  const store = open()
  const c = store.read(id),
    m = c.manifest
  if (mode !== '--worker') {
    check(process.stdin.isTTY && process.stdout.isTTY)
    const ui = createInterface({ input: process.stdin, output: process.stdout })
    console.log(m.title, phase, digest(m), m.windowsUtc[phase])
    console.log(
      'Up to three trial attempts. Review payment terms and timing before approving.',
    )
    const answer = await ui.question(
      'Type CAPTURE followed by a space and the full manifest digest to authorize this phase > ',
    )
    ui.close()
    check(answer === 'CAPTURE ' + digest(m))
    const result = spawnSync(
      process.execPath,
      [__filename, id, phase, '--worker', digest(m)],
      { stdio: ['ignore', 'ignore', 'ignore'], timeout: 320000 },
    )
    console.log(
      result.status === 0
        ? 'Phase complete.'
        : 'Capture stopped. Inspect campaign status before further action.',
    )
    return result.status === 0 ? 0 : 1
  }
  check(
    !process.stdin.isTTY && digest(m) === version && !c.reserved && !c.failed,
  )
  check(require('@primuslabs/zktls-core-sdk/package.json').version === '0.3.9')
  const window = m.windowsUtc[phase]
  check(
    (phase === 'opening'
      ? ['AGREED', 'OPENING_CAPTURE']
      : ['ACTIVE', 'CLOSING_CAPTURE']
    ).includes(c.state) &&
      Date.now() >= Date.parse(window.startInclusive) &&
      Date.now() < Date.parse(window.endExclusive),
  )
  const file = fs.lstatSync('.env.local')
  check(
    file.isFile() &&
      file.uid === process.getuid() &&
      (file.mode & 0o777) === 0o600 &&
      file.nlink === 1,
  )
  check(
    (fs.lstatSync('.').mode & 0o077) === 0 &&
      fs
        .readFileSync('.gitignore', 'utf8')
        .split(/\r?\n/)
        .includes('/.env.local'),
  )
  const { PRIMUS_APP_ID: app, PRIMUS_APP_SECRET: secret } = parseEnv(
    fs.readFileSync('.env.local', 'utf8'),
  )
  check(
    require('ethers').utils.computeAddress(secret).toLowerCase() ===
      app.toLowerCase(),
  )
  const { PrimusCoreTLS } = require('@primuslabs/zktls-core-sdk')
  const sdk = new PrimusCoreTLS()
  sdk.reportEventIfNeeded = () => {}
  const raw = await sdk.init(app, secret, {
    backend: 'native',
    concurrency: 1,
    logLevel: 'error',
  })
  check(
    raw === true ||
      String((typeof raw === 'string' ? JSON.parse(raw) : raw)?.retcode) ===
        '0',
  )
  const offset = phase === 'opening' ? 0 : 3
  check(c.proofs.length >= offset && c.proofs.length < offset + 3)
  for (let i = c.proofs.length - offset; i < 3; i++) {
    const response = await fetch(
      'https://api.padolabs.org/public/app/quote?appId=' +
        encodeURIComponent(app),
      { redirect: 'error', signal: AbortSignal.timeout(10000) },
    )
    check(response.ok)
    const quote = await response.json(),
      q = quote.result
    check(
      quote.rc === 0 &&
        q &&
        /^\d+$/.test(String(q.remainingQuota)) &&
        Number(q.remainingQuota) >= 3 - i &&
        !q.expiryTime,
    )
    for (const obj of [quote, q]) {
      check(obj.isFree !== false && obj.isTrial !== false)
      for (const [k, v] of Object.entries(obj))
        if (
          /billing|charge|cost|price|payment|cardRequired|isPaid|autoRenew|subscription|plan|quotaType/i.test(
            k,
          )
        )
          check([null, false, 0, '0', '', 'free', 'trial', 'none'].includes(v))
    }
    const { reserved } = store.reserve(id, phase, i, version)
    try {
      const input = sdk.generateRequestParams(
        requestFor(m.posts[i]),
        selectors,
        {
          additionParams: require('./verification.cjs').canonical(
            context(m, phase, m.posts[i], reserved.nonce),
          ),
          attMode: { algorithmType: 'proxytls', resultType: 'plain' },
        },
      )
      const att = await sdk.startAttestation(input, { timeout: 95000 })
      check(sdk.verifyAttestation(att))
      const proof = Object.fromEntries(
        [
          'recipient',
          'request',
          'reponseResolve',
          'data',
          'attConditions',
          'timestamp',
          'additionParams',
          'signatures',
        ].map((k) => [k, att[k]]),
      )
      check(
        ![app, secret].some((v) =>
          JSON.stringify(proof)
            .toLowerCase()
            .includes(v.slice(2).toLowerCase()),
        ),
      )
      store.accept(id, proof)
    } catch {
      store.fail(id)
      throw Error()
    }
  }
  return 0
}
operate().then(
  (code) => process.exit(code),
  () => {
    if (mode !== '--worker')
      console.error('Operator authorization or campaign check failed.')
    process.exit(1)
  },
)
