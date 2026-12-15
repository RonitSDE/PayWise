/** Text the app shares through the share sheet. Pure functions, so wording lives in one place and is testable. */
import { explorerTxUrl } from '../config/env'
import { SOL_MINT } from '../shared/constants'
import { formatUsd, haircutLabel } from './format'
import type { Acceptance, Quote, Receipt, SeekerProof } from './types'

export const verdictText = (q: Quote) =>
  `${q.market.symbol} offer check: market valuation ${formatUsd(q.assessment.marketValue)}, minimum quoted proceeds ` +
  `${formatUsd(q.assessment.minimum)} USDC (${haircutLabel(q.assessment.lossBps).text}). Checked ${new Date(q.quote.fetchedAt).toISOString()} with PAYWISE: CoinGecko ` +
  (q.quote.router === 'Direct USDC' ? 'market data · direct USDC payment.' : 'market data vs a Jupiter quote. Quotes can change before execution.')

export const usdcCounterofferText = (q: Quote, recipient: string) =>
  `Could we settle this payment in USDC instead? Current minimum quoted proceeds are ${formatUsd(q.assessment.minimum)} ` +
  `against a market valuation of ${formatUsd(q.assessment.marketValue)}. ${recipient ? 'Recipient: ' + recipient + '. ' : ''}` +
  'Please confirm the agreed amount before sending.'

/** Solana Pay transfer request URI (https://docs.solanapay.com/spec). */
export const solanaPayUri = (recipient: string, quantity: string, mint: string) =>
  `solana:${recipient}?amount=${encodeURIComponent(quantity)}${mint === SOL_MINT ? '' : `&spl-token=${mint}`}&label=PAYWISE`

export const paymentRequestText = (recipient: string, quantity: string, mint: string, symbol: string) =>
  `Payment request: ${quantity} ${symbol}\n${solanaPayUri(recipient, quantity, mint)}\nVerify recipient, mint and amount in your wallet.`

export function signedTermsText(acceptance: Acceptance, seeker: SeekerProof | null): string {
  const seekerNote =
    seeker?.verified && seeker.owner === acceptance.owner
      ? [
          '',
          `Separate check, not covered by the signature above: PAYWISE's backend found Seeker Genesis Token #${seeker.memberNumber} ` +
            `in this wallet on ${new Date(seeker.checkedAt).toISOString()}. Verify it onchain yourself before relying on it.`,
        ]
      : []
  return [
    'PAYWISE · Signed compensation terms',
    acceptance.message,
    `Recipient Ed25519 signature (base58): ${acceptance.authorization}`,
    `SHA-256: ${acceptance.digest}`,
    ...seekerNote,
    'The recipient wallet signed the exact text above. Amounts are in token base units and USDC micro-units.',
  ].join('\n\n')
}

export function receiptsText(rows: [label: string, receipt: Receipt][]): string {
  return [
    'PAYWISE · Finalized Solana receipts',
    'Public links can reveal wallet and amount information.',
    ...rows.map(([label, r]) => `${label} · slot ${r.slot}\n${explorerTxUrl(r.signature)}`),
    'Reserve transfers do not pay bills.',
  ].join('\n\n')
}
