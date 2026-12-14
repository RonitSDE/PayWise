/** Wires the real provider clients together behind one shared upstream budget. */
import { usdcMintOn } from '../../../shared/constants.ts'
import type { AppConfig } from '../config/config.ts'
import { createCoinGeckoClient } from './coingecko.ts'
import { createJupiterClient } from './jupiter.ts'
import { createSeekerGenesisClient } from './seekerGenesis.ts'
import { createSolanaRpcClient } from './solanaRpc.ts'
import type { Providers } from './types.ts'
import { createUpstreamClient, type Fetcher } from './upstream.ts'

export type { Providers } from './types.ts'

export function createProviders(
  config: Pick<AppConfig, 'coingeckoApiKey' | 'jupiterApiKey' | 'solanaNetwork' | 'solanaRpcUrl' | 'upstreamRequestsPerMinute'>,
  fetcher?: Fetcher,
): Providers {
  const upstream = createUpstreamClient({ fetcher, requestsPerMinute: config.upstreamRequestsPerMinute })
  return {
    ...createCoinGeckoClient(config.coingeckoApiKey, upstream),
    ...createJupiterClient(config.jupiterApiKey, upstream),
    ...createSolanaRpcClient(config.solanaRpcUrl, upstream, usdcMintOn(config.solanaNetwork)),
    ...createSeekerGenesisClient(config.solanaRpcUrl, upstream),
  }
}
