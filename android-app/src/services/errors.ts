/**
 * Turns wallet and network failures into plain messages. Based on Solana Mobile's MWA and Seeker Connect
 * troubleshooting guidance: cancellation is a normal outcome, and a missing wallet must not look like a dead button.
 */
const CANCEL_CODES = ['cancelled', 'request-declined', 'authorization-declined', 'ERROR_ASSOCIATION_CANCELLED']

const BY_CODE: Record<string, string> = {
  'no-wallet-found':
    'No Solana wallet app found on this phone. Install a Mobile Wallet Adapter wallet (for example Phantom or Solflare), then try again.',
  'association-failed': "Couldn't reach your wallet. Open the wallet app once, then try again.",
  'session-closed': 'The wallet session ended. If you approved a transaction, check its status before trying again.',
  'backend-not-configured':
    'Live mode is not connected to a PAYWISE server in this build yet. Switch to Demo to explore with no real funds.',
  'backend-unavailable': "The PAYWISE server isn't responding right now. Try again in a minute, or switch to Demo.",
  'not-configured': 'This build does not include Seeker Connect. Use "Use another wallet".',
}

export function friendlyError(error: unknown): string {
  const err = error as { code?: unknown; message?: unknown } | null
  const code = String(err?.code ?? '')
  const message = String(err?.message ?? '')

  if (CANCEL_CODES.includes(code) || /CancellationException|cancelled by user|declined|rejected/i.test(message))
    return 'Cancelled in your wallet. Nothing was signed or sent.'
  if (/no installed wallet|ActivityNotFoundException|No Activity found/i.test(message))
    return BY_CODE['no-wallet-found']!
  if (BY_CODE[code]) return BY_CODE[code]
  if (/Network request failed|aborted|timeout/i.test(message))
    return 'Network problem reaching PAYWISE. Check your connection and try again.'
  return message || 'Something went wrong. Please try again.'
}
