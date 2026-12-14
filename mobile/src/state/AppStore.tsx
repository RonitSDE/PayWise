/**
 * App store: one reducer, exposed through context with three operations.
 *   update(patch)  change in-memory state
 *   commit(patch)  change state AND write the journey to disk before returning (use before wallet/chain steps,
 *                  so a crash cannot lose a signature)
 *   run(label, fn) run one user task at a time with a busy label and friendly error handling
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from 'react'
import * as Haptics from 'expo-haptics'
import { describeError, logEvent } from '../services/diagnostics'
import { friendlyError } from '../services/errors'
import { journeyStore, pickJourney } from '../services/storage/journeyStore'
import { initialState, type AppState } from './appState'

type Patch = Partial<AppState>

interface Store {
  state: AppState
  update(patch: Patch): void
  commit(patch?: Patch): Promise<void>
  run(label: string, task: () => Promise<void>): void
}

const StoreContext = createContext<Store | null>(null)

const reducer = (state: AppState, patch: Patch): AppState => ({ ...state, ...patch })

export function AppStoreProvider({ children }: React.PropsWithChildren) {
  const [state, dispatch] = useReducer(reducer, initialState)
  // Latest state, updated synchronously so consecutive update()/commit() calls in one task see each other.
  const latest = useRef(state)
  latest.current = state
  const busy = useRef(false)

  const update = useCallback((patch: Patch) => {
    latest.current = { ...latest.current, ...patch }
    dispatch(patch)
  }, [])

  const commit = useCallback(
    async (patch: Patch = {}) => {
      update(patch)
      await journeyStore.save(pickJourney(latest.current))
    },
    [update],
  )

  const run = useCallback(
    (label: string, task: () => Promise<void>) => {
      if (busy.current || !latest.current.ready) return
      busy.current = true
      update({ loading: label, notice: '' })
      task()
        .catch((error: unknown) => {
          logEvent(`task "${label}" failed: ${describeError(error)}`)
          update({ notice: friendlyError(error) })
        })
        .finally(() => {
          busy.current = false
          update({ loading: '' })
        })
    },
    [update],
  )

  // Restore the saved journey and onboarding flag once: with a saved wallet it resumes that journey, without one
  // it shows the connect screen.
  useEffect(() => {
    Promise.all([journeyStore.load().catch(() => null), journeyStore.isOnboarded().catch(() => true)]).then(
      ([journey, onboarded]) => update({ ...(journey ?? {}), onboarded, ready: true }),
    )
  }, [update])

  // Keep the saved journey in step with edits (commit() covers the moments that must not be lost).
  const persisted = state.ready ? JSON.stringify(pickJourney(state)) : null
  useEffect(() => {
    if (persisted)
      journeyStore
        .save(JSON.parse(persisted))
        .catch(() => update({ notice: 'Device storage failed; keep transaction signatures.' }))
  }, [persisted, update])

  const store = useMemo(() => ({ state, update, commit, run }), [state, update, commit, run])
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}

export function useAppStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useAppStore must be used inside AppStoreProvider')
  return store
}

/** Light success haptic; never fails a task. */
export const hapticSuccess = () => {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
}
