/**
 * Turns wallet and network failures into plain messages. Based on Solana Mobile's MWA and Seeker Connect
 * troubleshooting guidance: cancellation is a normal outcome, and a missing wallet must not look like a dead button.
 */
const CANCEL_CODES = ['cancelled', 'request-declined', 'authorization-declined', 'ERROR_ASSOCIATION_CANCELLED']

const BY_CODE: Record<string, string> = {
  'no-wallet-found': 'No Solana wallet app found. Install Phantom or Solflare, then try again.',
  'association-failed': "Couldn't reach your wallet. Open the wallet app once, then try again.",
  'session-closed': 'The wallet session ended. If you approved a transaction, check its status before trying again.',
  'backend-not-configured':
    "Live prices aren't available in this version of the app yet. Disconnect on Home and choose “Try a demo” to explore.",
  'backend-unavailable': "PayWise isn't responding right now. Try again in a minute.",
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
    return "Can't reach PayWise. Check your internet connection and try again."
  return message || 'Something went wrong. Please try again.'
}
