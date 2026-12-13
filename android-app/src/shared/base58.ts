/**
 * Bitcoin-alphabet base58, used for Solana addresses and signatures.
 * Dependency-free and platform-neutral (Uint8Array only), so the backend and the app share it.
 */

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const MAX_ENCODED_LENGTH = 100

export class Base58Error extends Error {}

export function encodeBase58(bytes: Uint8Array): string {
  let n = 0n
  for (const b of bytes) n = n * 256n + BigInt(b)
  let out = ''
  while (n > 0n) {
    out = ALPHABET[Number(n % 58n)] + out
    n /= 58n
  }
  for (const b of bytes) {
    if (b !== 0) break
    out = '1' + out
  }
  return out
}

/** Decodes base58. When `expectedLength` is given, the decoded byte length must match it exactly. */
export function decodeBase58(input: unknown, expectedLength?: number): Uint8Array {
  if (typeof input !== 'string' || input.length === 0 || input.length > MAX_ENCODED_LENGTH)
    throw new Base58Error('Invalid base58')
  let n = 0n
  for (const c of input) {
    const digit = ALPHABET.indexOf(c)
    if (digit < 0) throw new Base58Error('Invalid base58')
    n = n * 58n + BigInt(digit)
  }
  const body: number[] = []
  while (n > 0n) {
    body.unshift(Number(n % 256n))
    n /= 256n
  }
  const leadingZeros = /^1*/.exec(input)![0].length
  const result = new Uint8Array(leadingZeros + body.length)
  result.set(body, leadingZeros)
  if (expectedLength !== undefined && result.length !== expectedLength) throw new Base58Error('Invalid base58 length')
  return result
}
