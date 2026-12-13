/** Process entry point: load config, start the server, shut down cleanly on SIGTERM/SIGINT. */
import { createApp } from './app.ts'
import { loadConfig } from './config/config.ts'

const log = (event: Record<string, unknown>) => console.log(JSON.stringify({ time: new Date().toISOString(), ...event }))

const config = loadConfig()
if (!config.coingeckoApiKey || !config.jupiterApiKey)
  log({ level: 'warn', msg: 'COINGECKO_API_KEY or JUPITER_API_KEY missing; live offer checks will return 503' })

const server = createApp({ config, log })
server.listen(config.port, '0.0.0.0', () =>
  log({ level: 'info', msg: 'PAYWISE API ready', port: config.port, trustProxyHops: config.trustProxyHops }),
)

for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => {
    log({ level: 'info', msg: 'shutting down', signal })
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(1), 10_000).unref()
  })
