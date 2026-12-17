'use strict'
const { createHash, createPublicKey, verify } = require('node:crypto')
const { ethers } = require('ethers')
const evidenceRules = require('./evidence-rules.cjs')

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

const rules = evidenceRules({
  ...ethers.utils,
  partyKey,
  sha: (value) => createHash('sha256').update(value).digest('hex'),
})
const { check, roles, digest, historical, prepareReview, reviewProofs } = rules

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
function review(bundle) {
  const id = prepareReview(bundle)
  if (id !== historical) {
    for (const role of roles)
      confirm(bundle.manifest, role, bundle.confirmations[role])
  }
  return reviewProofs(bundle, id)
}

module.exports = { ...rules, review, confirm }
