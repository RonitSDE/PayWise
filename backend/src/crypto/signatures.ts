/**
 * Ed25519 wallet signatures. Every "the wallet signed this" check in the API goes through here.
 */
import { createHash, createPublicKey, verify, type KeyObject } from 'node:crypto'
import { ADDRESS_BYTES, SIGNATURE_BYTES } from '../../../shared/constants.ts'
import { ensure, HttpStatus } from '../domain/errors.ts'
import { base58Bytes } from '../domain/validation.ts'

/** DER SubjectPublicKeyInfo header for a raw 32-byte Ed25519 key (RFC 8410). */
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')

/** Node KeyObject for a raw 32-byte Solana public key. */
export function ed25519KeyFromBytes(publicKey: Uint8Array): KeyObject {
  return createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, publicKey]), format: 'der', type: 'spki' })
}

/** True when `signature` (raw 64 bytes) is `publicKey`'s signature over `message`. Never throws on a bad key. */
export function isValidSignature(publicKey: Uint8Array, message: Uint8Array, signature: Uint8Array): boolean {
  try {
    return verify(null, message, ed25519KeyFromBytes(publicKey), signature)
  } catch {
    return false
  }
}

/**
 * Requires that `wallet` (base58 address) signed the UTF-8 `message`, with `authorization` as the base58 signature.
 * Malformed input is a 400; a well-formed signature that does not verify is a 403.
 */
export function requireWalletSignature(
  wallet: string,
  message: string,
  authorization: unknown,
  { code, reason }: { code: string; reason: string },
): void {
  const publicKey = base58Bytes(wallet, ADDRESS_BYTES, code)
  const signature = base58Bytes(authorization, SIGNATURE_BYTES, code)
  ensure(isValidSignature(publicKey, Buffer.from(message), signature), code, reason, HttpStatus.Forbidden)
}

export function sha256Hex(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex')
}
