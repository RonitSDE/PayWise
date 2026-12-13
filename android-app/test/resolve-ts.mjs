// Lets `node --test` run the app's framework-free TypeScript (domain, shared, state selectors) without a bundler:
// resolves extensionless relative imports the way Metro does and loads .ts as ES modules (the Expo template's
// package.json is CommonJS). Not for components: JSX and React Native imports are out of scope here.
import { register } from 'node:module'

register(
  'data:text/javascript,' +
    encodeURIComponent(`
      import { existsSync } from 'node:fs'
      import { fileURLToPath } from 'node:url'
      export async function resolve(specifier, context, next) {
        if (/^\\.\\.?\\//.test(specifier) && !/\\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL) {
          for (const ext of ['.ts', '.tsx', '/index.ts']) {
            const url = new URL(specifier + ext, context.parentURL)
            if (existsSync(fileURLToPath(url))) return next(url.href, context)
          }
        }
        return next(specifier, context)
      }
      export async function load(url, context, next) {
        if (url.startsWith('file:') && url.endsWith('.ts')) return next(url, { ...context, format: 'module-typescript' })
        return next(url, context)
      }
    `),
  import.meta.url,
)

globalThis.__DEV__ = false
