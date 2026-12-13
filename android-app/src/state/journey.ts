/** The part of the journey that survives an app restart: signatures, pending transfers, bills, history. */
import { SOL_MINT } from '../shared/constants'
import type { ArchivedReceipt, Bill, Receipt } from '../domain/types'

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
  maxLoss: string
  history: ArchivedReceipt[]
  swapSig: string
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
  maxLoss: '10',
  history: [],
  swapSig: '',
}

export const PERSISTED_KEYS = Object.keys(initialJourney) as (keyof PersistedJourney)[]

export function pickJourney(source: PersistedJourney): PersistedJourney {
  return Object.fromEntries(PERSISTED_KEYS.map((k) => [k, source[k]])) as unknown as PersistedJourney
}
