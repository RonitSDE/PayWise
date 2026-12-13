/**
 * The whole app state in one typed object: the persisted journey plus screen/session state.
 * Replaces v0.6's 47 separate useState calls in App.tsx.
 */
import type { DemoStage } from '../domain/demo'
import type {
  Acceptance,
  Intelligence,
  Plan,
  Quote,
  RadarResult,
  RadarWatch,
  ReserveProof,
  SeekerProof,
} from '../domain/types'
import { initialJourney, type PersistedJourney } from './journey'

export type Mode = 'demo' | 'live'
export type Tab = 'home' | 'offer' | 'reserve' | 'activity'

export interface SessionState {
  ready: boolean
  onboarded: boolean
  mode: Mode
  tab: Tab
  /** Label of the running task, '' when idle. */
  loading: string
  /** User-facing notice, '' when none. */
  notice: string

  quote: Quote | null
  intel: Intelligence | null
  acceptance: Acceptance | null
  customMint: boolean
  showJourney: boolean

  watch: RadarWatch | null
  radar: RadarResult | null
  radarStatus: string

  plan: Plan | null
  reserveBalance: string | undefined
  reserveProof: ReserveProof | null

  seekerReady: boolean
  seekerProof: SeekerProof | null
  walletInfo: string
  widgetEnabled: boolean

  demoStage: DemoStage
  scannerOpen: boolean
  billFormOpen: boolean
}

export type AppState = PersistedJourney & SessionState

export const initialSession: SessionState = {
  ready: false,
  onboarded: true,
  mode: 'demo',
  tab: 'home',
  loading: '',
  notice: '',
  quote: null,
  intel: null,
  acceptance: null,
  customMint: false,
  showJourney: false,
  watch: null,
  radar: null,
  radarStatus: '',
  plan: null,
  reserveBalance: undefined,
  reserveProof: null,
  seekerReady: false,
  seekerProof: null,
  walletInfo: '',
  widgetEnabled: false,
  demoStage: 0,
  scannerOpen: false,
  billFormOpen: false,
}

export const initialState: AppState = { ...initialJourney, ...initialSession }

/** Clearing the assessment whenever its inputs change keeps a verdict from describing a different offer. */
export const CLEARED_ASSESSMENT = { quote: null, intel: null } as const satisfies Partial<AppState>

/** Everything that belongs to one payday journey; reset when it is archived. */
export const CLEARED_JOURNEY = {
  quote: null,
  intel: null,
  payment: null,
  swap: null,
  receipt: null,
  orderId: '',
  reserveSig: '',
  reservePending: false,
  reserveAmount: '',
  reserveDest: '',
  swapSig: '',
  sig: '',
  sender: '',
  watch: null,
  radar: null,
  plan: null,
  reserveProof: null,
} as const satisfies Partial<AppState>
