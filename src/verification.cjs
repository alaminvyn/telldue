'use strict'
const { createHash, createPublicKey, verify } = require('node:crypto')
const { ethers } = require('ethers')
const {
  arrayify,
  concat,
  hexZeroPad,
  hexlify,
  keccak256,
  recoverAddress,
  toUtf8Bytes,
} = ethers.utils
const signer = '0x5Ed3176045F68617B0958a61ac1868875C98C14d'
const historical =
  '38ea68af4a0653fef879b8f426f0e813f8a76ff6cbe15805d09a7e984022de84'
const endpoint = 'https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts'
const phases = ['opening', 'closing']
const roles = ['brand', 'creator']
const fields = {
  uri: 'uri',
  cid: 'cid',
  authorDid: 'author.did',
  likeCount: 'likeCount',
  repostCount: 'repostCount',
}
const selectors = Object.entries(fields).map(([keyName, path]) => ({
  keyName,
  parseType: 'json',
  parsePath: '$.posts[0].' + path,
}))
const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
function check(ok, reason = 'Invalid evidence') {
  if (!ok) throw new Error(reason)
}
function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']'
  if (v && typeof v === 'object')
    return (
      '{' +
      Object.keys(v)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical(v[k]))
        .join(',') +
      '}'
    )
  if (typeof v === 'number') check(Number.isSafeInteger(v))
  return JSON.stringify(v)
}
const same = (a, b) => canonical(a) === canonical(b)
const sha = (v) => createHash('sha256').update(v).digest('hex')
const digest = (m) => sha(canonical(m))
const keys = (obj, names) =>
  check(
    obj &&
      typeof obj === 'object' &&
      !Array.isArray(obj) &&
      same(Object.keys(obj).sort(), names.split(' ').sort()),
    'Unexpected fields',
  )
function identity(p) {
  keys(p, 'uri cid authorDid')
  check(
    /^did:plc:[a-z2-7]{24}$/.test(p.authorDid) &&
      /^b[a-z2-7]{58}$/.test(p.cid) &&
      /^at:\/\/did:plc:[a-z2-7]{24}\/app\.bsky\.feed\.post\/[a-z2-7]{13}$/.test(
        p.uri,
      ) &&
      p.uri.split('/')[2] === p.authorDid,
    'Invalid Bluesky post identity',
  )
}
function requestFor(post) {
  identity(post)
  return {
    url: endpoint + '?uris=' + encodeURIComponent(post.uri),
    method: 'GET',
    header: {},
    body: '',
  }
}
function partyKey(encoded) {
  check(
    typeof encoded === 'string' && /^[A-Za-z0-9_-]{87}$/.test(encoded),
    'Provide both public keys',
  )
  const raw = Buffer.from(encoded, 'base64url')
  check(raw[0] === 4 && raw.toString('base64url') === encoded, 'Invalid key')
  return createPublicKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: raw.subarray(1, 33).toString('base64url'),
      y: raw.subarray(33).toString('base64url'),
    },
  })
}
function validateManifest(m) {
  if (digest(m) === historical) return
  keys(
    m,
    'schema id revision title parties posts windowsUtc maximumPhaseSpreadMs minimumNet',
  )
  check(
    m.schema === 'telldue.v2' &&
      uuid.test(m.id) &&
      Number.isSafeInteger(m.revision) &&
      m.revision > 0,
    'Invalid agreement version',
  )
  keys(m.parties, 'brand creator')
  for (const role of roles) {
    keys(m.parties[role], 'name key')
    partyKey(m.parties[role].key)
  }
  check(
    m.parties.brand.key !== m.parties.creator.key,
    'Use two distinct signing keys',
  )
  for (const s of [m.title, ...roles.map((r) => m.parties[r].name)])
    check(
      typeof s === 'string' &&
        s.trim().length > 0 &&
        s.length <= 90 &&
        !/[\x00-\x1f<>]/.test(s),
      'Invalid name',
    )
  check(
    Array.isArray(m.posts) &&
      m.posts.length === 3 &&
      new Set(m.posts.map((p) => p.uri)).size === 3,
    'Choose three different posts',
  )
  m.posts.forEach(identity)
  check(
    Number.isSafeInteger(m.minimumNet) &&
      m.minimumNet > 0 &&
      Number.isSafeInteger(m.maximumPhaseSpreadMs) &&
      m.maximumPhaseSpreadMs >= 1000,
    'Invalid goal or spread',
  )
  keys(m.windowsUtc, 'opening closing')
  let end = 0
  for (const phase of phases) {
    const w = m.windowsUtc[phase]
    keys(w, 'startInclusive endExclusive')
    const start = Date.parse(w.startInclusive)
    check(
      new Date(start).toISOString() === w.startInclusive && start >= end,
      'Overlapping or invalid windows',
    )
    end = Date.parse(w.endExclusive)
    check(
      new Date(end).toISOString() === w.endExclusive &&
        end - start >= m.maximumPhaseSpreadMs,
      'Window shorter than spread',
    )
  }
}
function confirm(m, role, signature) {
  check(
    roles.includes(role) &&
      typeof signature === 'string' &&
      /^[\w-]{86}$/.test(signature),
    'Malformed confirmation',
  )
  const message = Buffer.from('telldue.agree.v2|' + role + '|' + digest(m))
  check(
    verify(
      'sha256',
      message,
      { key: partyKey(m.parties[role].key), dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url'),
    ),
    'Confirmation rejected',
  )
}
function context(m, phase, post, nonce) {
  return {
    purpose: 'telldue.capture.v1',
    manifestSha256: digest(m),
    phase,
    post,
    nonce,
    expiresMs: Date.parse(m.windowsUtc[phase].endExclusive),
  }
}
function proofHash(a) {
  const hash = (parts) => keccak256(concat(parts.map((p) => toUtf8Bytes(p))))
  return keccak256(
    concat([
      arrayify(a.recipient),
      hash(['url', 'header', 'method', 'body'].map((k) => a.request[k])),
      hash(
        a.reponseResolve.flatMap((s) => [s.keyName, s.parseType, s.parsePath]),
      ),
      toUtf8Bytes(a.data),
      toUtf8Bytes(a.attConditions),
      hexZeroPad(hexlify(BigInt(a.timestamp)), 8),
      toUtf8Bytes(a.additionParams),
    ]),
  )
}
function counter(value) {
  check(
    ['number', 'string'].includes(typeof value) &&
      /^(0|[1-9]\d*)$/.test(String(value)) &&
      Number.isSafeInteger(Number(value)),
    'Invalid counter',
  )
  return Number(value)
}
function verifyProof(m, a) {
  keys(
    a,
    'recipient request reponseResolve data attConditions timestamp additionParams signatures',
  )
  check(
    a.recipient === ethers.constants.AddressZero &&
      Number.isSafeInteger(a.timestamp),
    'Invalid recipient or time',
  )
  const c = JSON.parse(a.additionParams)
  check(phases.includes(c.phase) && uuid.test(c.nonce), 'Invalid challenge')
  const index = m.posts.findIndex((p) => same(p, c.post))
  check(
    index >= 0 &&
      same(c, {
        ...context(m, c.phase, m.posts[index], c.nonce),
        algorithmType: 'proxytls',
      }),
    'Unbound campaign or post',
  )
  check(
    a.timestamp >= Date.parse(m.windowsUtc[c.phase].startInclusive) &&
      a.timestamp < c.expiresMs,
    'Outside measurement window',
  )
  check(
    same(a.request, { ...requestFor(c.post), header: '' }),
    'Unexpected source request',
  )
  check(
    same(
      a.reponseResolve,
      selectors.map((s) => ({ ...s, parseType: '' })),
    ) &&
      same(
        JSON.parse(a.attConditions),
        selectors.map((s) => ({
          op: 'REVEAL_STRING',
          field: s.parsePath,
          reveal_id: s.keyName,
        })),
      ),
    'Unexpected extraction rules',
  )
  const data = JSON.parse(a.data)
  keys(data, 'uri cid authorDid likeCount repostCount')
  check(
    ['uri', 'cid', 'authorDid'].every((k) => data[k] === c.post[k]),
    'Substituted post',
  )
  const likeCount = counter(data.likeCount),
    repostCount = counter(data.repostCount)
  const hash = proofHash(a)
  check(
    Array.isArray(a.signatures) &&
      a.signatures.length === 1 &&
      /^0x[\da-f]{130}$/i.test(a.signatures[0]) &&
      recoverAddress(hash, a.signatures[0]).toLowerCase() ===
        signer.toLowerCase(),
    'Untrusted signature',
  )
  return {
    phase: c.phase,
    index,
    nonce: c.nonce,
    hash,
    timestamp: a.timestamp,
    likeCount,
    repostCount,
  }
}
function reconcile(rows, goal, spread) {
  const seen = new Set()
  for (const r of rows) {
    for (const key of [r.phase + ':' + r.index, r.nonce, r.hash]) {
      check(!seen.has(key), 'Duplicate proof, slot or nonce')
      seen.add(key)
    }
  }
  for (const phase of phases) {
    const times = rows.filter((r) => r.phase === phase).map((r) => r.timestamp)
    if (times.length)
      check(
        Math.max(...times) - Math.min(...times) <= spread,
        'Capture spread exceeded',
      )
  }
  if (rows.length !== 6) return { decision: 'unresolved', rows }
  const contributions = [0, 1, 2].map((index) => {
    const [a, b] = phases.map((p) =>
      rows.find((r) => r.index === index && r.phase === p),
    )
    return String(
      BigInt(b.likeCount) +
        BigInt(b.repostCount) -
        BigInt(a.likeCount) -
        BigInt(a.repostCount),
    )
  })
  const net = contributions.reduce((total, n) => total + BigInt(n), 0n)
  return {
    decision: net >= BigInt(goal) ? 'completed' : 'shortfall',
    rows,
    net: String(net),
    goal,
    contributions,
  }
}
function review(bundle) {
  keys(bundle, 'manifest proofs confirmations')
  const { manifest: m, proofs, confirmations } = bundle
  validateManifest(m)
  const id = digest(m)
  if (id === historical) keysOrEmpty(confirmations)
  else {
    keys(confirmations, 'brand creator')
    for (const role of roles) confirm(m, role, confirmations[role])
  }
  check(Array.isArray(proofs) && proofs.length <= 6, 'Unexpected proof count')
  return {
    manifestDigest: id,
    historical: id === historical,
    signer,
    ...reconcile(
      proofs.map((a) => verifyProof(m, a)),
      m.minimumNet ?? m.rule.minimumNet,
      m.maximumPhaseSpreadMs,
    ),
  }
}
function keysOrEmpty(v) {
  check(same(v, {}), 'Historical campaign has fictional participants')
}
module.exports = {
  canonical,
  digest,
  sha,
  review,
  verifyProof,
  confirm,
  validateManifest,
  identity,
  check,
  requestFor,
  selectors,
  context,
  reconcile,
  phases,
  roles,
  uuid,
}
