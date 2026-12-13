/**
 * Minimal Solana wire-format reader: enough to prove a signed transaction is byte-for-byte the message we issued,
 * and that the expected wallet signed it.
 */
import { ADDRESS_BYTES, SIGNATURE_BYTES } from '../../../shared/constants.ts'
import { isValidSignature } from '../crypto/signatures.ts'
import { ensure } from '../domain/errors.ts'
import { base58Bytes } from '../domain/validation.ts'

const MAX_PACKET_BYTES = 1232
const MAX_BASE64_LENGTH = 2400
const MAX_SIGNERS = 16
const VERSION_PREFIX = 0x80

export interface WireTransaction {
  /** Serialized message: the bytes every signer signs. */
  message: Buffer
  signatures: Buffer[]
  /** Public keys of the required signers, in signature order. */
  signerKeys: Buffer[]
}

export function parseWireTransaction(base64: unknown): WireTransaction {
  ensure(
    typeof base64 === 'string' && base64.length <= MAX_BASE64_LENGTH && /^[A-Za-z0-9+/]+={0,2}$/.test(base64),
    'TX',
    'Invalid transaction',
  )
  const bytes = Buffer.from(base64, 'base64')
  ensure(bytes.length > 70 && bytes.length <= MAX_PACKET_BYTES, 'TX', 'Invalid transaction length')

  const signatureCount = bytes[0]!
  ensure(signatureCount >= 1 && signatureCount <= MAX_SIGNERS, 'TX', 'Unsupported signature count')
  const message = bytes.subarray(1 + SIGNATURE_BYTES * signatureCount)
  ensure(message.length >= 36, 'TX', 'Truncated message')

  const versioned = (message[0]! & VERSION_PREFIX) !== 0
  ensure(!versioned || message[0] === VERSION_PREFIX, 'TX', 'Unsupported transaction version')
  const header = versioned ? 1 : 0
  ensure(message[header] === signatureCount, 'TX', 'Signature header mismatch')
  const keyCount = message[header + 3]!
  ensure(
    keyCount >= signatureCount && keyCount < 128 && message.length >= header + 4 + ADDRESS_BYTES * keyCount,
    'TX',
    'Invalid account keys',
  )

  const keysStart = header + 4
  return {
    message,
    signatures: Array.from({ length: signatureCount }, (_, i) =>
      bytes.subarray(1 + SIGNATURE_BYTES * i, 1 + SIGNATURE_BYTES * (i + 1)),
    ),
    signerKeys: Array.from({ length: signatureCount }, (_, i) =>
      message.subarray(keysStart + ADDRESS_BYTES * i, keysStart + ADDRESS_BYTES * (i + 1)),
    ),
  }
}

/** Requires `signed` to carry exactly `original`'s message and a valid signature from `wallet`. */
export function assertSignedBy(original: string, signed: unknown, wallet: string): WireTransaction {
  const issued = parseWireTransaction(original)
  const returned = parseWireTransaction(signed)
  ensure(issued.message.equals(returned.message), 'TX_CHANGED', 'Signed message differs from approved order')
  const publicKey = base58Bytes(wallet, ADDRESS_BYTES)
  const index = returned.signerKeys.findIndex((k) => k.equals(publicKey))
  ensure(index >= 0, 'TX_SIGNER', 'Wallet is not a required signer')
  ensure(
    isValidSignature(publicKey, returned.message, returned.signatures[index]!),
    'TX_SIGNER',
    'Invalid wallet signature',
  )
  return returned
}
