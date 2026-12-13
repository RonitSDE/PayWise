/** App-wide side effects that run for the life of the app: notifications, deep links, Seeker detection, widget. */
import { useEffect, useState } from 'react'
import { AppState as RNAppState, Linking, NativeModules } from 'react-native'
import { paywiseApi } from '../services/api/paywiseApi'
import { configureNotifications, notify, OFFER_SCREEN, onNotificationOpened } from '../services/notifications'
import { isSeekerConnectAvailable, restoreSeekerSession } from '../services/wallet/seekerConnect'
import { useAppStore } from '../state/AppStore'
import { coverage, isLive } from '../state/selectors'

/** Re-renders every `intervalMs`, for time-based UI (badge expiry). */
export function useClock(intervalMs = 30_000): number {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}

export function useAppLifecycle(): void {
  const { update } = useAppStore()

  useEffect(() => {
    configureNotifications()
    const stopNotifications = onNotificationOpened((screen) => {
      if (screen === OFFER_SCREEN) update({ mode: 'live', tab: 'offer' })
    })
    const links = Linking.addEventListener('url', ({ url }) => {
      if (url === 'paywise://home') update({ tab: 'home' })
    })
    isSeekerConnectAvailable().then((available) => {
      update({ seekerReady: available })
      if (available) void restoreSeekerSession()
    })
    return () => {
      stopNotifications()
      links.remove()
    }
  }, [update])
}

const RADAR_INTERVAL_MS = 35_000
const RADAR_MAX_WATCH_MS = 24 * 60 * 60 * 1000

/**
 * Payday Radar polling. Foreground only (by design and disclosed in the UI): polls while the app is active,
 * pauses in the background, and notifies once per newly found transfer.
 */
export function usePaydayRadar(): void {
  const { state, update } = useAppStore()
  const { watch, payment } = state
  const live = isLive(state)

  useEffect(() => {
    if (!live || !watch || payment) return
    let mounted = true
    let busy = false
    let foreground = RNAppState.currentState === 'active'
    const notified = new Set<string>()

    async function check() {
      if (!mounted || !foreground || busy || !watch) return
      if (Date.now() - watch.since > RADAR_MAX_WATCH_MS) {
        update({ watch: null, radarStatus: 'Watch expired after 24 hours. Start a new watch.' })
        return
      }
      busy = true
      try {
        const result = await paywiseApi.radar(watch)
        if (!mounted) return
        update({
          radar: result,
          radarStatus: result.matches.length
            ? 'Matching finalized transfer found. Review and claim.'
            : result.limited
              ? 'No match in bounded scan. Older transfers or RPC gaps may be missed.'
              : 'No matching finalized transfer yet.',
        })
        for (const match of result.matches) {
          if (notified.has(match.signature)) continue
          notified.add(match.signature)
          await notify('PAYWISE · Payment detected', 'Open PAYWISE to review a matching finalized transfer.', {
            ask: false,
            screen: OFFER_SCREEN,
          })
        }
      } catch (error) {
        if (mounted) update({ radarStatus: (error as Error)?.message || 'Radar temporarily unavailable.' })
      } finally {
        busy = false
      }
    }

    void check()
    const timer = setInterval(check, RADAR_INTERVAL_MS)
    const subscription = RNAppState.addEventListener('change', (next) => {
      foreground = next === 'active'
      if (foreground) void check()
    })
    return () => {
      mounted = false
      clearInterval(timer)
      subscription.remove()
    }
  }, [live, watch, payment, update])
}

/** Mirrors reserve coverage onto the optional Android home-screen widget. */
export function useWidgetSync(): void {
  const { state } = useAppStore()
  const { covered, percent } = coverage(state)
  const enabled = state.widgetEnabled && isLive(state) && state.ready
  useEffect(() => {
    try {
      NativeModules.PaywiseWidget?.update(
        enabled,
        covered == null ? 'Reserve not checked' : `${percent}% of recorded obligations reserved`,
        covered == null ? 'Open app to refresh' : `Last app view ${new Date().toLocaleString()}`,
      )
    } catch {
      /* widget optional */
    }
  }, [enabled, percent, covered])
}

export const hasWidget = () => !!NativeModules.PaywiseWidget
