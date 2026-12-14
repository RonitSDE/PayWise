/** Shared test fixtures: a running app on a random port, wallets that can sign, and a fake-provider builder. */
import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { encodeBase58 } from '../../shared/base58.ts'
import type { Database } from '../src/repositories/database.ts'
import { createApp } from '../src/app.ts'
import { loadConfig } from '../src/config/config.ts'
import type { Providers } from '../src/providers/types.ts'

export { SOL_MINT as SOL, USDC_MINT as USDC } from '../../shared/constants.ts'
export { encodeBase58 }

/** Tests supply only the provider methods a scenario needs. */
export const fakeProviders = (partial: Partial<Providers> = {}) => partial as Providers

export interface TestWallet {
  address: string
  publicKey: Buffer
  privateKey: KeyObject
  /** Base58 signature over UTF-8 `text` or raw bytes. */
  sign(data: string | Uint8Array): string
  /** Raw 64-byte signature over `data`. */
  signRaw(data: Uint8Array): Uint8Array
}

export function createWallet(): TestWallet {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const raw = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32)
  return {
    address: encodeBase58(raw),
    publicKey: raw,
    privateKey,
    sign: (data) => encodeBase58(sign(null, typeof data === 'string' ? Buffer.from(data) : data, privateKey)),
    signRaw: (data) => sign(null, data, privateKey),
  }
}

export interface RunningApp {
  server: Server
  post(path: string, body: unknown): Promise<{ status: number; body: any }>
  get(path: string): Promise<{ status: number; body: any }>
  close(): Promise<void>
}

export async function startApp(
  providers: Partial<Providers> = {},
  { dbPath = ':memory:', env = {}, db }: { dbPath?: string; env?: Record<string, string>; db?: Database } = {},
): Promise<RunningApp> {
  const server = createApp({
    config: loadConfig({ DB_PATH: dbPath, ...env }),
    providers: fakeProviders(providers),
    ...(db ? { db } : {}),
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const send = async (path: string, init?: RequestInit) => {
    const response = await fetch(base + path, init)
    return { status: response.status, body: await response.json() }
  }
  return {
    server,
    post: (path, body) => send(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    get: (path) => send(path),
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
}

/** A minimal v0 transaction whose only signer is `signer`, as Jupiter would return it unsigned. */
export function unsignedOrderFor(signer: TestWallet) {
  const message = Buffer.concat([Buffer.from([128, 1, 0, 0, 1]), signer.publicKey, Buffer.alloc(32), Buffer.from([0, 0])])
  const wire = (signature: Uint8Array) => Buffer.concat([Buffer.from([1]), signature, message]).toString('base64')
  const signature = sign(null, message, signer.privateKey)
  return { unsigned: wire(Buffer.alloc(64)), signed: wire(signature), signature: encodeBase58(signature) }
}
