import { SOL_MINT, USDC_MINT } from '../shared/constants'

/** Quick picks so nobody has to paste a 44-character mint on a phone. Any other mint can still be entered. */
export const QUICK_TOKENS = [
  { symbol: 'SOL', mint: SOL_MINT, defaultQuantity: '2' },
  { symbol: 'SKR', mint: 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3', defaultQuantity: '1000' },
  { symbol: 'BONK', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', defaultQuantity: '20000000' },
  { symbol: 'JUP', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', defaultQuantity: '400' },
  { symbol: 'WIF', mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', defaultQuantity: '300' },
  { symbol: 'USDC', mint: USDC_MINT, defaultQuantity: '250' },
] as const

export const isQuickToken = (mint: string) => QUICK_TOKENS.some((t) => t.mint === mint)

/** Haircut presets, in percent. */
export const HAIRCUT_PRESETS = ['2', '5', '10'] as const

/** Liquidity floor sent with every assessment (USD). */
export const MIN_LIQUIDITY_USD = 10_000
