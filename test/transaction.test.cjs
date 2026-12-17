// Offline-only isolated module instances. No test verification key is accepted in production.
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, mkdtempSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const crypto = require('node:crypto')
const { ethers } = require('ethers')
const { encodeAttestation } = require('@primuslabs/zktls-core-sdk/dist/utils')
const { manifest } = require('../public/historical.json')
const {
  digest,
  context,
  selectors,
  requestFor,
} = require('../src/verification.cjs')
function isolated(name, resolve, clock, rewrite = (s) => s) {
  const code = rewrite(
    readFileSync(join(__dirname, '../src/' + name + '.cjs'), 'utf8'),
  )
  const instance = { exports: {} }
  new Function('module', 'require', 'Date', code)(instance, resolve, clock)
  return instance.exports
}
test('offline six signed slots, competing submissions, restart, idempotent final result', async () => {
  const signer = ethers.Wallet.createRandom()
  let now = Date.now()
  class Clock extends Date {
    static now() {
      return now
    }
  }
  const rules = isolated('evidence-rules', require, Clock, (source) =>
    source.replace(
      '0x5Ed3176045F68617B0958a61ac1868875C98C14d',
      signer.address,
    ),
  )
  const verifier = isolated(
    'verification',
    (name) => (name === './evidence-rules.cjs' ? rules : require(name)),
    Clock,
  )
  const { open } = isolated(
    'store',
    (name) => (name === './verification.cjs' ? verifier : require(name)),
    Clock,
  )
  const path = join(
    mkdtempSync(join(tmpdir(), 'telldue-test-')),
    'ledger.sqlite',
  )
  const db = open(path),
    other = open(path)
  const parties = {},
    signatures = {}
  for (const role of ['brand', 'creator']) {
    const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
    const jwk = pair.publicKey.export({ format: 'jwk' })
    parties[role] = {
      name: role,
      key: Buffer.concat([
        Buffer.from([4]),
        ...['x', 'y'].map((k) => Buffer.from(jwk[k], 'base64url')),
      ]).toString('base64url'),
    }
    signatures[role] = (m) =>
      crypto
        .sign(
          'sha256',
          Buffer.from('telldue.agree.v2|' + role + '|' + digest(m)),
          { key: pair.privateKey, dsaEncoding: 'ieee-p1363' },
        )
        .toString('base64url')
  }
  const win = (offset) => ({
    startInclusive: new Date(now + offset).toISOString(),
    endExclusive: new Date(now + offset + 60000).toISOString(),
  })
  const {
    campaign: { manifest: m },
    token,
  } = db.create({
    title: 'Isolated test',
    posts: manifest.posts,
    minimumNet: 1,
    maximumPhaseSpreadMs: 45000,
    parties,
    windowsUtc: { opening: win(10000), closing: win(100000) },
  })
  db.edit(m.id, token, digest(m))
  for (const role of ['brand', 'creator'])
    db.approve(m.id, role, signatures[role](m))
  let first, last
  for (const phase of ['opening', 'closing']) {
    now = Date.parse(m.windowsUtc[phase].startInclusive) + 1
    for (const [index, post] of m.posts.entries()) {
      const { reserved } = db.reserve(m.id, phase, index, digest(m))
      const proof = {
        recipient: ethers.constants.AddressZero,
        request: { ...requestFor(post), header: '' },
        reponseResolve: selectors.map((s) => ({ ...s, parseType: '' })),
        data: JSON.stringify({
          ...post,
          likeCount: phase === 'opening' ? '1' : '2',
          repostCount: '0',
        }),
        attConditions: JSON.stringify(
          selectors.map((s) => ({
            op: 'REVEAL_STRING',
            field: s.parsePath,
            reveal_id: s.keyName,
          })),
        ),
        timestamp: now,
        additionParams: JSON.stringify({
          ...context(m, phase, post, reserved.nonce),
          algorithmType: 'proxytls',
        }),
      }
      proof.signatures = [
        ethers.utils.joinSignature(
          signer._signingKey().signDigest(encodeAttestation(proof)),
        ),
      ]
      assert.throws(() =>
        require('../src/verification.cjs').verifyProof(m, proof),
      )
      if (first) assert.throws(() => other.accept(m.id, first))
      first ??= proof
      last = proof
      const results = await Promise.allSettled(
        [db, other].map(async (connection) => connection.accept(m.id, proof)),
      )
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
    }
  }
  const saved = db.read(m.id)
  assert.equal(saved.state, 'RECONCILED')
  assert.equal(saved.outcome.decision, 'completed')
  assert.equal(saved.outcome.net, '3')
  other.close()
  db.close()
  const reopened = open(path)
  assert.throws(() => reopened.accept(m.id, last))
  assert.deepEqual(reopened.read(m.id), saved)
  reopened.close()
})
