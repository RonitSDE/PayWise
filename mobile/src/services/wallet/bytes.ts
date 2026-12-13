import { Buffer } from 'buffer'

// Plain Uint8Array views: the `buffer` package's Buffer type is not assignable to Uint8Array under the template's
// TypeScript version.
const view = (b: Buffer) => new Uint8Array(b.buffer, b.byteOffset, b.byteLength)

export const fromBase64 = (s: string) => view(Buffer.from(s, 'base64'))
export const fromUtf8 = (s: string) => view(Buffer.from(s, 'utf8'))
export const toBase64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64')

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}
