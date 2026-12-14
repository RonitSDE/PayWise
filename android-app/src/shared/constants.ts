/** Solana mints and sizes shared by the backend and the app. Dependency-free. */

/** Mainnet USDC. Offers, prices and quotes always name this mint, whichever network settles the payment. */
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
/** Circle's devnet USDC (faucet.circle.com), used on chain when testing on devnet. */
export const USDC_MINT_DEVNET = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'

export const SOLANA_NETWORKS = ['mainnet-beta', 'devnet'] as const
export type SolanaNetwork = (typeof SOLANA_NETWORKS)[number]

/** The USDC mint that moves on chain for `network`. */
export const usdcMintOn = (network: SolanaNetwork) => (network === 'devnet' ? USDC_MINT_DEVNET : USDC_MINT)

/** The mint that moves on chain for an offer in `mint`: only USDC differs between networks. */
export const settlementMint = (network: SolanaNetwork, mint: string) => (mint === USDC_MINT ? usdcMintOn(network) : mint)
export const SOL_MINT = 'So11111111111111111111111111111111111111112'
export const USDC_DECIMALS = 6

export const ADDRESS_BYTES = 32
export const SIGNATURE_BYTES = 64

/** Largest SPL token amount (u64). */
export const U64_MAX = 18446744073709551615n
