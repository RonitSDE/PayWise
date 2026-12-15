/** The part of the journey that survives an app restart: signatures, pending transfers, bills, history. */
import { SOL_MINT } from '../shared/constants'
import type { Acceptance, ArchivedReceipt, Bill, Receipt, ReserveProof } from '../domain/types'

export interface PersistedJourney {
  owner: string
  mint: string
  quantity: string
  sender: string
  sig: string
  reserve: string
  bills: Bill[]
  payment: Receipt | null
  swap: Receipt | null
  receipt: Receipt | null
  orderId: string
  reserveSig: string
  reservePending: boolean
  reserveAmount: string
  reserveDest: string
  /** Last valid block height of the pending reserve transfer; 0 when unknown. */
  reserveValidUntil: number
  maxLoss: string
  history: ArchivedReceipt[]
  swapSig: string
  /** Terms the recipient signed for this payday; kept across restarts and price refreshes. */
  acceptance: Acceptance | null
  /**
   * Server-verified proof that the savings wallet is the user's, with its own expiry. Kept across restarts because
   * proving it means switching wallet accounts, and Android often closes the app in the background meanwhile.
   */
  reserveProof: ReserveProof | null
}

export const initialJourney: PersistedJourney = {
  owner: '',
  mint: SOL_MINT,
  quantity: '0.1',
  sender: '',
  sig: '',
  reserve: '',
  bills: [],
  payment: null,
  swap: null,
  receipt: null,
  orderId: '',
  reserveSig: '',
  reservePending: false,
  reserveAmount: '',
  reserveDest: '',
  reserveValidUntil: 0,
  maxLoss: '10',
  history: [],
  swapSig: '',
  acceptance: null,
  reserveProof: null,
}

export const PERSISTED_KEYS = Object.keys(initialJourney) as (keyof PersistedJourney)[]

export function pickJourney(source: PersistedJourney): PersistedJourney {
  return Object.fromEntries(PERSISTED_KEYS.map((k) => [k, source[k]])) as unknown as PersistedJourney
}
