/** Process entry point: load config, start the server, shut down cleanly on SIGTERM/SIGINT. */
import { createApp } from './app.ts'
import { loadConfig } from './config/config.ts'
import { checkDatabase, openDatabase } from './repositories/database.ts'

const log = (event: Record<string, unknown>) => console.log(JSON.stringify({ time: new Date().toISOString(), ...event }))

const config = loadConfig()
if (!config.coingeckoApiKey || !config.jupiterApiKey)
  log({ level: 'warn', msg: 'COINGECKO_API_KEY or JUPITER_API_KEY missing; live offer checks will return 503' })

const db = openDatabase({ url: config.dbUrl, path: config.dbPath })
try {
  await checkDatabase(db) // runs migrations; stop now rather than serve requests that will all fail
} catch (error) {
  log({ level: 'error', msg: 'database unavailable', error: (error as Error).message })
  process.exit(1)
}
log({ level: 'info', msg: 'database ready', engine: config.dbUrl ? 'postgres' : 'sqlite' })

const server = createApp({ config, log, db })
server.listen(config.port, '0.0.0.0', () =>
  log({ level: 'info', msg: 'PAYWISE API ready', port: config.port, trustProxyHops: config.trustProxyHops }),
)

// Last-resort logging: record the cause, then exit so the platform restarts a clean process.
process.on('unhandledRejection', (reason) => {
  log({ level: 'error', msg: 'unhandled rejection', error: reason instanceof Error ? reason.stack : String(reason) })
  process.exit(1)
})
process.on('uncaughtException', (error) => {
  log({ level: 'error', msg: 'uncaught exception', error: error.stack })
  process.exit(1)
})

for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => {
    log({ level: 'info', msg: 'shutting down', signal })
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(1), 10_000).unref()
  })
