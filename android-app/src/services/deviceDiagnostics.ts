/** Phone facts and app foreground/background changes for the diagnostics log. React Native only. */
import { AppState, Platform } from 'react-native'
import { logEvent } from './diagnostics'

/** Phone and build facts that explain most wallet failures. Logged once per wallet session. */
export function deviceSummary(extra: Record<string, string>): string {
  const constants = Platform.constants as { Release?: string; Model?: string; Manufacturer?: string; Brand?: string }
  const facts = {
    os: `${Platform.OS} ${constants.Release ?? ''} (API ${String(Platform.Version)})`.trim(),
    device: [constants.Manufacturer ?? constants.Brand, constants.Model].filter(Boolean).join(' ') || 'unknown',
    ...extra,
  }
  return Object.entries(facts)
    .map(([key, value]) => `${key}=${value}`)
    .join(' | ')
}

let watching = false
/** Records PayWise going to the background (wallet opened) and coming back (wallet closed). */
export function watchAppState() {
  if (watching) return
  watching = true
  AppState.addEventListener('change', (state) => logEvent(`app: ${state}`))
}
