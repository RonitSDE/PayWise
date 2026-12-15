/**
 * Composition root: the only place that knows the concrete classes. Everything else receives its dependencies,
 * which is what lets tests swap providers and storage without touching production code.
 */
import type { Server } from 'node:http'
import { usdcMintOn } from '../../shared/constants.ts'
import type { AppConfig } from './config/config.ts'
import type { ChainReceipt } from './domain/types.ts'
import { createHttpServer, Reply, type Route } from './http/server.ts'
import { createProviders, type Providers } from './providers/index.ts'
import { PaymentClaimRepository, ReserveTransferRepository } from './repositories/claimRepositories.ts'
import { checkDatabase, openDatabase, type Database } from './repositories/database.ts'
import { OrderRepository } from './repositories/orderRepository.ts'
import { offerRoutes } from './routes/offerRoutes.ts'
import { paydayRoutes } from './routes/paydayRoutes.ts'
import { reserveRoutes } from './routes/reserveRoutes.ts'
import { seekerRoutes } from './routes/seekerRoutes.ts'
import { createOfferService } from './services/offerService.ts'
import { createPaymentService, type IncomeReceipt } from './services/paymentService.ts'
import { createRadarService } from './services/radarService.ts'
import { createReserveService } from './services/reserveService.ts'
import { createSeekerService } from './services/seekerService.ts'
import { createSwapService } from './services/swapService.ts'

export interface AppDependencies {
  config: AppConfig
  /** Defaults to the real CoinGecko/Jupiter/RPC clients. Tests pass fakes. */
  providers?: Providers
  log?: (event: Record<string, unknown>) => void
  /** Defaults to Postgres at config.dbUrl, else SQLite at config.dbPath. */
  db?: Database
}

export function createApp({
  config,
  providers = createProviders(config),
  log,
  db = openDatabase({ url: config.dbUrl, path: config.dbPath }),
}: AppDependencies): Server {
  const paymentClaims = new PaymentClaimRepository<IncomeReceipt>(db)

  const offers = createOfferService({ market: providers, swaps: providers })
  const services = {
    offers,
    payments: createPaymentService({ chain: providers, claims: paymentClaims, network: config.solanaNetwork }),
    radar: createRadarService({
      chain: providers,
      isClaimed: (...key) => paymentClaims.isClaimed(...key),
      network: config.solanaNetwork,
    }),
    swaps: createSwapService({
      offers,
      swaps: providers,
      chain: providers,
      orders: new OrderRepository(db),
      network: config.solanaNetwork,
    }),
    reserve: createReserveService({
      chain: providers,
      transfers: new ReserveTransferRepository<ChainReceipt>(db),
      usdcMint: usdcMintOn(config.solanaNetwork),
    }),
    seeker: createSeekerService({ seeker: providers }),
  }

  const health: Route = {
    method: 'GET',
    path: '/health',
    unmetered: true,
    // Liveness and readiness in one: 503 when the database cannot answer, so the platform stops routing here.
    handler: async () => {
      const database = await checkDatabase(db, 5_000).then(
        () => 'ok' as const,
        () => 'unavailable' as const,
      )
      const body = {
        ok: database === 'ok',
        configured: Boolean(config.coingeckoApiKey && config.jupiterApiKey),
        database,
        network: config.solanaNetwork,
      }
      return database === 'ok' ? body : new Reply(503, body)
    },
  }

  /** Digital Asset Links: wallets (Phantom, Solflare) use it to verify that the app naming this domain is PAYWISE. */
  const assetLinks: Route = {
    method: 'GET',
    path: '/.well-known/assetlinks.json',
    unmetered: true,
    // One relation per statement: Phantom documents exactly ["delegate_permission/common.handle_all_urls"].
    handler: async () =>
      ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'].map((relation) => ({
        relation: [relation],
        target: {
          namespace: 'android_app',
          package_name: config.androidPackage,
          sha256_cert_fingerprints: config.androidCertSha256,
        },
      })),
  }

  const server = createHttpServer({
    routes: [
      health,
      assetLinks,
      ...offerRoutes(services.offers),
      ...paydayRoutes(services),
      ...reserveRoutes(services.reserve),
      ...seekerRoutes(services.seeker),
    ],
    perClientRequestsPerMinute: config.perClientRequestsPerMinute,
    serviceRequestsPerMinute: config.apiRequestsPerMinute,
    trustProxyHops: config.trustProxyHops,
    log,
  })
  server.on('close', () => db.close())
  return server
}
