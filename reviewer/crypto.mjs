import { Signature } from '@noble/secp256k1'
import { keccak_256 } from '@noble/hashes/sha3'
import { sha256 } from '@noble/hashes/sha256'
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils'
import evidenceRules from '../src/evidence-rules.cjs'

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
function utf8(value) {
  if (typeof value !== 'string') throw Error('Expected signed string')
  const bytes = encoder.encode(value)
  if (decoder.decode(bytes) !== value) throw Error('Invalid UTF-8 input')
  return bytes
}
const arrayify = (value) =>
  typeof value === 'string' ? hexToBytes(value.slice(2)) : value
const prefixed = (value) => '0x' + bytesToHex(value)
function decodeBase64url(value, size) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value))
    throw Error('Invalid encoding')
  const binary = atob(value.replaceAll('-', '+').replaceAll('_', '/'))
  const canonical = btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
  if (canonical !== value || binary.length !== size)
    throw Error('Invalid encoding')
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}
function partyKey(value) {
  const raw = decodeBase64url(value, 65)
  if (raw[0] !== 4) throw Error('Invalid P-256 key')
  return raw
}
function recoverAddress(digest, signature) {
  const bytes = arrayify(signature)
  const recovery = bytes[64] >= 27 ? bytes[64] - 27 : bytes[64]
  if (recovery !== 0 && recovery !== 1)
    throw Error('Invalid recovery identifier')
  const parsed = Signature.fromCompact(bytes.subarray(0, 64))
  if (parsed.hasHighS()) throw Error('Noncanonical signature')
  const point = parsed
    .addRecoveryBit(recovery)
    .recoverPublicKey(arrayify(digest))
  return prefixed(keccak_256(point.toRawBytes(false).subarray(1)).subarray(12))
}

const rules = evidenceRules({
  sha: (value) => bytesToHex(sha256(utf8(value))),
  partyKey,
  arrayify,
  concat: (parts) => concatBytes(...parts.map(arrayify)),
  hexZeroPad: (hex, length) => '0x' + hex.slice(2).padStart(length * 2, '0'),
  hexlify: (number) => '0x' + number.toString(16),
  keccak256: (value) => prefixed(keccak_256(value)),
  recoverAddress,
  toUtf8Bytes: utf8,
})

export async function review(bundle) {
  const id = rules.prepareReview(bundle)
  if (id !== rules.historical) {
    for (const role of rules.roles) {
      const algorithm = { name: 'ECDSA', namedCurve: 'P-256' }
      const key = await crypto.subtle.importKey(
        'raw',
        partyKey(bundle.manifest.parties[role].key),
        algorithm,
        false,
        ['verify'],
      )
      rules.check(
        await crypto.subtle.verify(
          { name: 'ECDSA', hash: 'SHA-256' },
          key,
          decodeBase64url(bundle.confirmations[role], 64),
          utf8('telldue.agree.v2|' + role + '|' + id),
        ),
        'Confirmation rejected',
      )
    }
  }
  return rules.reviewProofs(bundle, id)
}
