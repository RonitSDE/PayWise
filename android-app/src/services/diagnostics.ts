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
