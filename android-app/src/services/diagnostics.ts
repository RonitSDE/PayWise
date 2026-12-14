/**
 * In-memory diagnostics: the last steps and raw errors of wallet and network tasks, so a failure on a real phone
 * can be read on screen and shared. Never log keys, signatures, payloads or full addresses.
 */
export type LogEntry = { at: string; message: string }

const MAX_ENTRIES = 60
const entries: LogEntry[] = []
const listeners = new Set<() => void>()

export function logEvent(message: string) {
  entries.push({ at: new Date().toISOString().slice(11, 23), message })
  if (entries.length > MAX_ENTRIES) entries.shift()
  listeners.forEach((listener) => listener())
}

/** Raw error fields for diagnosis: name, code and message, plus the first stack line. */
export function describeError(error: unknown): string {
  const err = error as { name?: unknown; code?: unknown; message?: unknown; stack?: unknown } | null
  const parts = [
    `name=${String(err?.name ?? typeof error)}`,
    err?.code !== undefined ? `code=${String(err.code)}` : '',
    `message=${String(err?.message ?? error)}`,
    typeof err?.stack === 'string' ? `at=${err.stack.split('\n')[1]?.trim() ?? ''}` : '',
  ]
  return parts.filter(Boolean).join(' | ')
}

/** Plain-language reading of common Mobile Wallet Adapter failures, logged next to the raw error. */
export function walletHint(error: unknown): string | undefined {
  const text = `${String((error as { code?: unknown })?.code ?? '')} ${String((error as { message?: unknown })?.message ?? '')}`
  if (/Session not established/i.test(text) && /cancel/i.test(text))
    return 'The wallet app opened but never connected back to PayWise. Unlock the wallet before connecting, update it, check it opens Solana wallet links by default, or try another wallet.'
  if (/Session not established/i.test(text)) return 'No wallet answered in time. Open the wallet app once, then try again.'
  if (/no installed wallet|ActivityNotFound|No Activity found/i.test(text)) return 'No app on this phone handles Solana wallet requests.'
  if (/declined|rejected|cancelled/i.test(text)) return 'The wallet refused or the request was cancelled inside the wallet.'
  if (/timeout/i.test(text)) return 'The wallet connected but did not answer the request in time.'
  return undefined
}

export const diagnostics = {
  entries: (): readonly LogEntry[] => entries,
  text: () => entries.map((entry) => `${entry.at} ${entry.message}`).join('\n'),
  clear: () => {
    entries.length = 0
    listeners.forEach((listener) => listener())
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}
