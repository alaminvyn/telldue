const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const crypto = require('node:crypto')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { Worker } = require('node:worker_threads')
const {
  review,
  digest,
  reconcile,
  verifyProof,
  context,
  selectors,
  requestFor,
} = require('../src/verification.cjs')
const { open } = require('../src/store.cjs')
const example = require('../public/historical.json')
const result = review(example)
test('six preserved signatures and historical shortfall', () => {
  assert.equal(result.rows.length, 6)
  assert.equal(result.decision, 'shortfall')
  assert.equal(result.net, '0')
  assert.equal(review(example).manifestDigest, result.manifestDigest)
})
for (const [name, change] of Object.entries({
  'incorrect signer': (a) => (a.signatures = example.proofs[1].signatures),
  'wrong origin': (a) => (a.request.url = 'https://example.org'),
  'post substitution': (a) => (a.data = example.proofs[1].data),
  'wrong JSONPath': (a) => (a.reponseResolve[0].parsePath = '$.posts[1].uri'),
  'changed context': (a) =>
    (a.additionParams = example.proofs[3].additionParams),
  'expired capture': (a) =>
    (a.timestamp = JSON.parse(a.additionParams).expiresMs),
  'too early': (a) => (a.timestamp = 1),
  'missing counter': (a) => {
    const d = JSON.parse(a.data)
    delete d.likeCount
    a.data = JSON.stringify(d)
  },
  'negative counter': (a) => {
    const d = JSON.parse(a.data)
    d.repostCount = '-1'
    a.data = JSON.stringify(d)
  },
  'changed counter': (a) => {
    const d = JSON.parse(a.data)
    d.likeCount = '5'
    a.data = JSON.stringify(d)
  },
})) {
  test(name, () => {
    const a = structuredClone(example.proofs[0])
    change(a)
    assert.throws(() => verifyProof(example.manifest, a))
  })
}
test('duplicates, nonce replay, digest replay, spread and outcomes', () => {
  for (const k of ['nonce', 'hash']) {
    const rows = structuredClone(result.rows)
    rows[1][k] = rows[0][k]
    assert.throws(() => reconcile(rows, 1, 45000))
  }
  assert.throws(() =>
    review({ ...example, proofs: [example.proofs[0], example.proofs[0]] }),
  )
  assert.throws(() => reconcile(result.rows, 1, 1000))
  assert.equal(
    review({ ...example, proofs: example.proofs.slice(1) }).decision,
    'unresolved',
  )
  const rows = structuredClone(result.rows)
  rows.find((r) => r.phase === 'closing').likeCount++
  assert.equal(reconcile(rows, 1, 45000).decision, 'completed')
})
function participant(name) {
  const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const { x, y } = pair.publicKey.export({ format: 'jwk' })
  const key = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(x, 'base64url'),
    Buffer.from(y, 'base64url'),
  ]).toString('base64url')
  const sign = (m) =>
    crypto
      .sign(
        'sha256',
        Buffer.from('telldue.agree.v2|' + name + '|' + digest(m)),
        { key: pair.privateKey, dsaEncoding: 'ieee-p1363' },
      )
      .toString('base64url')
  return { party: { key, name }, sign }
}
function fixture() {
  const brand = participant('brand'),
    creator = participant('creator')
  const now = Date.now()
  const window = (t) => ({
    startInclusive: new Date(now + t).toISOString(),
    endExclusive: new Date(now + t + 60000).toISOString(),
  })
  return {
    brand,
    creator,
    terms: {
      parties: { brand: brand.party, creator: creator.party },
      posts: example.manifest.posts,
      title: 'Test',
      windowsUtc: { opening: window(10000), closing: window(100000) },
      maximumPhaseSpreadMs: 45000,
      minimumNet: 1,
    },
  }
}
test('bilateral signing, draft authorization, invalidation and restart', () => {
  const { brand, creator, terms } = fixture(),
    path = join(fs.mkdtempSync(join(tmpdir(), 'td-test-')), 'state.sqlite')
  let db = open(path)
  const {
    token,
    campaign: { manifest: m },
  } = db.create(terms)
  assert.throws(() => db.edit(m.id, '0'.repeat(64), digest(m)))
  db.edit(m.id, token, digest(m))
  db.approve(m.id, 'brand', brand.sign(m))
  assert.throws(() => db.approve(m.id, 'creator', brand.sign(m)))
  assert.equal(db.approve(m.id, 'creator', creator.sign(m)).state, 'AGREED')
  db.close()
  db = open(path)
  assert.equal(db.read(m.id).state, 'AGREED')
  const next = db.edit(m.id, token, digest(m), { ...terms, minimumNet: 2 })
  assert.deepEqual(next.confirmations, {})
  db.edit(m.id, token, digest(next.manifest))
  assert.throws(() => db.approve(m.id, 'brand', brand.sign(m)))
  db.close()
})
test('concurrent SQLite slot claims, failed acceptance rollback and restart', async () => {
  const { brand, creator, terms } = fixture(),
    path = join(fs.mkdtempSync(join(tmpdir(), 'td-lock-')), 'state.sqlite')
  let db = open(path)
  const {
    token,
    campaign: { manifest: m },
  } = db.create(terms)
  db.edit(m.id, token, digest(m))
  db.approve(m.id, 'brand', brand.sign(m))
  db.approve(m.id, 'creator', creator.sign(m))
  const attempt = () =>
    new Promise((resolve, reject) => {
      const worker = new Worker(
        `
 const {workerData:w,parentPort}=require('node:worker_threads')
 const db=require(w.store).open(w.path)
 Date.now=()=>w.now
 try{db.reserve(w.id,'opening',0,w.version);parentPort.postMessage(true)}
 catch{parentPort.postMessage(false)}
 finally{db.close()}`,
        {
          eval: true,
          workerData: {
            store: require.resolve('../src/store.cjs'),
            path,
            id: m.id,
            version: digest(m),
            now: Date.parse(m.windowsUtc.opening.startInclusive) + 1,
          },
        },
      )
      worker.once('error', reject)
      worker.once('message', resolve)
    })
  assert.equal(
    (await Promise.all([attempt(), attempt()])).filter(Boolean).length,
    1,
  )
  const nonce = db.read(m.id).reserved.nonce
  assert.throws(() => db.accept(m.id, example.proofs[0]))
  db.close()
  db = open(path)
  assert.equal(db.read(m.id).reserved.nonce, nonce)
  assert.equal(db.read(m.id).proofs.length, 0)
  db.close()
})
test('static delivery excludes credentials, operator and data', () => {
  for (const name of fs.readdirSync('public')) {
    assert.match(name, /^[a-z0-9-]+\.(png|woff2|css|html|svg|json|js)$/)
    assert.doesNotMatch(
      fs.readFileSync('public/' + name, 'utf8'),
      /PRIMUS_APP_|\.env\.local|appSecret|appSignature/,
    )
  }
})
