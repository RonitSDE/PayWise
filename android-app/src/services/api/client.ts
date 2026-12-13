import { env, isApiUrlAllowed } from '../../config/env'

const DEFAULT_TIMEOUT_MS = 20_000

/** Error carrying the backend's machine-readable code, for callers that branch on it. */
export class ApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(message: string, code: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

/** POSTs JSON to the PAYWISE backend with a timeout. Every endpoint goes through here. */
export async function post<T>(path: string, body: unknown, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  if (!isApiUrlAllowed(env.apiUrl)) throw new ApiError('Live mode needs a PAYWISE server.', 'backend-not-configured', 0)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(env.apiUrl + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    // A proxy or a sleeping host can answer with HTML; treat anything that isn't JSON as "server unavailable".
    const json = await response.json().catch(() => {
      throw new ApiError(`Server unavailable (${response.status})`, 'backend-unavailable', response.status)
    })
    if (!response.ok)
      throw new ApiError(json.message || `Request failed (${response.status})`, json.code ?? '', response.status)
    return json as T
  } finally {
    clearTimeout(timer)
  }
}
