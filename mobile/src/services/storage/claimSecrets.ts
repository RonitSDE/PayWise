/**
 * Per-payment claim secrets, kept in the device keystore. The secret binds a verified payment to this device's
 * journey; it is kept after archiving so an exact retry can still recover the receipt.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'

const OPTIONS = { keychainService: 'paywise-claims-v1' }
const HEX_SECRET = /^[a-f0-9]{64}$/

const keys = (owner: string, mint: string, signature: string) => ({
  /** v0.4 stored secrets in AsyncStorage; migrated on first read. */
  legacy: `paywise-claim:${owner}:${mint}:${signature}`,
  secure: `claim.${owner}.${mint}.${signature}`,
})

const randomHex = (bytes: number) =>
  Array.from(globalThis.crypto.getRandomValues(new Uint8Array(bytes)), (v) => v.toString(16).padStart(2, '0')).join('')

export async function getOrCreateClaimSecret(owner: string, mint: string, signature: string): Promise<string> {
  const k = keys(owner, mint, signature)
  const stored = await SecureStore.getItemAsync(k.secure, OPTIONS)
  if (stored) return stored

  const legacy = await AsyncStorage.getItem(k.legacy)
  if (legacy && !HEX_SECRET.test(legacy)) throw new Error('Invalid stored claim. Do not overwrite recovery data.')
  const secret = legacy ?? randomHex(32)
  await SecureStore.setItemAsync(k.secure, secret, OPTIONS)
  await AsyncStorage.removeItem(k.legacy)
  return secret
}
