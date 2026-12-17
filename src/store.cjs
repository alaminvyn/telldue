const { DatabaseSync } = require('node:sqlite')
const { randomUUID, randomBytes } = require('node:crypto')
const {
  digest,
  sha,
  review,
  verifyProof,
  validateManifest,
  confirm,
  check,
  roles,
  phases,
} = require('./verification.cjs')
const fs = require('node:fs')
function campaignState(c, now = Date.now()) {
  if (c.outcome) return 'RECONCILED'
  const starts = c.manifest.windowsUtc
  if (c.failed) return 'UNRESOLVED'
  const count = c.proofs.length
  if (!count && now >= Date.parse(starts.opening.endExclusive)) return 'EXPIRED'
  if (
    (count < 3 && now >= Date.parse(starts.opening.endExclusive)) ||
    now >= Date.parse(starts.closing.endExclusive)
  )
    return 'UNRESOLVED'
  if (!c.pending) return 'DRAFT'
  if (!roles.every((r) => c.confirmations[r])) return 'AGREEMENT_PENDING'
  if (count < 3) return count || c.reserved ? 'OPENING_CAPTURE' : 'AGREED'
  return count > 3 || c.reserved ? 'CLOSING_CAPTURE' : 'ACTIVE'
}
function open(path = '.local/telldue.sqlite') {
  if (require('node:worker_threads').isMainThread) process.umask(0o077)
  if (path.startsWith('.local/'))
    fs.mkdirSync('.local', { mode: 0o700, recursive: true })
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
 CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY, owner TEXT NOT NULL, body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS slots(id TEXT, phase TEXT, idx INTEGER, nonce TEXT UNIQUE NOT NULL,
 hash TEXT UNIQUE, PRIMARY KEY(id,phase,idx));`)
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const value = fn()
      db.exec('COMMIT')
      return value
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
  function read(id, token) {
    const row = db.prepare('SELECT * FROM campaigns WHERE id=?').get(id)
    check(
      row && (token === undefined || sha(token) === row.owner),
      'Access denied',
    )
    const c = JSON.parse(row.body)
    return { ...c, state: campaignState(c) }
  }
  function mutate(id, fn, token) {
    return transaction(() => {
      const c = read(id, token)
      fn(c)
      delete c.state
      db.prepare('UPDATE campaigns SET body=? WHERE id=?').run(
        JSON.stringify(c),
        id,
      )
      return read(id)
    })
  }
  function draft(input, id, revision) {
    const manifest = { ...input, id, revision, schema: 'telldue.v2' }
    validateManifest(manifest)
    check(
      Date.parse(manifest.windowsUtc.opening.startInclusive) > Date.now(),
      'Start must be in the future',
    )
    return { manifest, confirmations: {}, proofs: [], pending: false }
  }
  function create(input) {
    const id = randomUUID(),
      token = randomBytes(32).toString('hex')
    const c = draft(input, id, 1)
    db.prepare('INSERT INTO campaigns VALUES(?,?,?)').run(
      id,
      sha(token),
      JSON.stringify(c),
    )
    return { campaign: read(id), token }
  }
  function edit(id, token, version, input) {
    check(typeof token === 'string' && token.length === 64)
    return mutate(
      id,
      (c) => {
        check(
          !c.reserved &&
            !c.proofs.length &&
            !c.failed &&
            digest(c.manifest) === version,
          'Locked or stale revision',
        )
        if (input) Object.assign(c, draft(input, id, c.manifest.revision + 1))
        else {
          check(c.state === 'DRAFT')
          c.pending = true
        }
      },
      token,
    )
  }
  function approve(id, role, signature) {
    return mutate(id, (c) => {
      check(
        c.state === 'AGREEMENT_PENDING' &&
          roles.includes(role) &&
          !c.confirmations[role],
      )
      confirm(c.manifest, role, signature)
      c.confirmations[role] = signature
    })
  }
  function reserve(id, phase, index, version) {
    return mutate(id, (c) => {
      const m = c.manifest,
        w = m.windowsUtc[phase],
        now = Date.now()
      check(
        digest(m) === version &&
          phases.includes(phase) &&
          !c.reserved &&
          !c.failed &&
          !c.outcome,
      )
      check(
        Number.isInteger(index) &&
          index >= 0 &&
          index < 3 &&
          c.proofs.length === phases.indexOf(phase) * 3 + index,
      )
      check(
        now >= Date.parse(w.startInclusive) && now < Date.parse(w.endExclusive),
        'Outside window',
      )
      for (const role of roles) confirm(m, role, c.confirmations[role])
      if (index)
        check(
          now - c.proofs[c.proofs.length - index].timestamp <
            m.maximumPhaseSpreadMs,
          'Spread exceeded',
        )
      c.reserved = { phase, index, nonce: randomUUID(), started: now }
      db.prepare('INSERT INTO slots VALUES(?,?,?,?,NULL)').run(
        id,
        phase,
        index,
        c.reserved.nonce,
      )
    })
  }
  function accept(id, proof) {
    return mutate(id, (c) => {
      const r = c.reserved,
        m = c.manifest
      check(r && !c.failed)
      const v = verifyProof(m, proof)
      check(v.phase === r.phase && v.index === r.index && v.nonce === r.nonce)
      const now = Date.now()
      check(
        v.timestamp >= r.started - 5000 &&
          v.timestamp <= now + 5000 &&
          now < Date.parse(m.windowsUtc[v.phase].endExclusive),
      )
      const result = db
        .prepare(
          'UPDATE slots SET hash=? WHERE id=? AND nonce=? AND hash IS NULL',
        )
        .run(v.hash, id, v.nonce)
      check(result.changes === 1)
      c.proofs.push(proof)
      delete c.reserved
      const decision = review(bundle(c))
      if (c.proofs.length === 6) {
        check(decision.decision !== 'unresolved')
        c.outcome = decision
      }
    })
  }
  function fail(id) {
    return mutate(id, (c) => {
      check(c.reserved)
      c.failed = true
    })
  }
  return {
    read,
    create,
    edit,
    approve,
    reserve,
    accept,
    fail,
    close: () => db.close(),
  }
}
function bundle({ manifest, confirmations, proofs }) {
  return { manifest, confirmations, proofs }
}
module.exports = { open, campaignState, bundle }
