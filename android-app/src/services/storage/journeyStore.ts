/**
 * Device persistence for the live journey and onboarding flag. Only the journey fields that must survive a restart
 * (signatures, pending transfers, bills, history) are stored; screen state is not.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { initialJourney, PERSISTED_KEYS, pickJourney, type PersistedJourney } from '../../state/journey'

export { pickJourney, type PersistedJourney }

const JOURNEY_KEY = 'paywise-journey-v1'
const ONBOARDED_KEY = 'paywise-onboarded-v1'

/** Accepts only fields with the expected type; anything else falls back to its default. */
function sanitize(raw: unknown): PersistedJourney {
  const stored = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const result: Record<string, unknown> = { ...initialJourney }
  for (const key of PERSISTED_KEYS) {
    const fallback = initialJourney[key]
    const value = stored[key]
    if (Array.isArray(fallback)) result[key] = Array.isArray(value) ? value : fallback
    else if (fallback === null) result[key] = value && typeof value === 'object' ? value : null
    else if (typeof value === typeof fallback && value !== '') result[key] = value
  }
  return result as unknown as PersistedJourney
}

export const journeyStore = {
  async load(): Promise<PersistedJourney> {
    const raw = await AsyncStorage.getItem(JOURNEY_KEY)
    return sanitize(raw ? JSON.parse(raw) : null)
  },
  save: (journey: PersistedJourney) => AsyncStorage.setItem(JOURNEY_KEY, JSON.stringify(pickJourney(journey))),

  async isOnboarded(): Promise<boolean> {
    return (await AsyncStorage.getItem(ONBOARDED_KEY)) === '1'
  },
  markOnboarded: () => AsyncStorage.setItem(ONBOARDED_KEY, '1'),
}
