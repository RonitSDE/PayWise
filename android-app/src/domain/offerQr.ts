/** PAYWISE offer QR codes: `{"type":"paywise-offer","mint","quantity","sender"}`. */
import { PublicKey } from '@solana/web3.js'
import { isTokenQuantity } from './format'

export interface ScannedOffer {
  mint: string
  quantity: string
  sender: string
}

/** Parses and validates a scanned QR payload. Throws a user-facing message for anything else. */
export function parseOfferQr(raw: string): ScannedOffer {
  let offer: Record<string, unknown>
  try {
    offer = JSON.parse(raw) as Record<string, unknown>
  } catch {
    throw new Error('Not a PAYWISE offer QR.')
  }
  const { type, mint, quantity, sender } = offer ?? {}
  if (
    type !== 'paywise-offer' ||
    typeof mint !== 'string' ||
    typeof quantity !== 'string' ||
    typeof sender !== 'string'
  )
    throw new Error('Not a PAYWISE offer QR.')
  try {
    new PublicKey(mint)
    new PublicKey(sender)
  } catch {
    throw new Error('Offer QR contains an invalid address.')
  }
  if (!isTokenQuantity(quantity) || !/[1-9]/.test(quantity)) throw new Error('Invalid offer amount.')
  return { mint, quantity, sender }
}
