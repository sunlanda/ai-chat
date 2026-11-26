import type { Locale } from '../types/chat'

/**
 * Runtime configuration of the chat client.
 *
 * A module-level object (instead of `import.meta.env`) keeps `@ai-chat/chat-ui`
 * usable from any bundler: the demo site, the IIFE widget and unit tests all
 * point it at their own API origin and tenant.
 */
export interface ChatRuntime {
  /** API origin, e.g. `https://support.example.com`. Empty = same origin. */
  apiBase: string
  /** Tenant public key (`pk_live_...`), sent as `X-Tenant-Key`. */
  tenantKey: string
}

let runtime: ChatRuntime = { apiBase: '', tenantKey: '' }

export const configureChat = (next: Partial<ChatRuntime>): ChatRuntime => {
  runtime = {
    apiBase: (next.apiBase ?? runtime.apiBase).replace(/\/+$/, ''),
    tenantKey: next.tenantKey ?? runtime.tenantKey,
  }
  return runtime
}

export const getChatRuntime = (): ChatRuntime => runtime

export const apiUrl = (path: string): string => `${runtime.apiBase}${path}`

/** Headers every tenant-scoped request needs. */
export const tenantHeaders = (extra: Record<string, string> = {}): Record<string, string> => ({
  ...extra,
  ...(runtime.tenantKey ? { 'X-Tenant-Key': runtime.tenantKey } : {}),
})

/** Resolve a server-relative asset path (`/files/x.png`) to a full URL. */
export const assetUrl = (url: string): string => {
  if (/^(https?:|data:|blob:)/.test(url)) return url
  return `${runtime.apiBase}${url.startsWith('/') ? '' : '/'}${url}`
}

interface ApiErrorBody {
  error?: { code?: string; message?: string }
}

export async function readApiError(response: Response): Promise<{ code: string; message: string }> {
  try {
    const body = (await response.json()) as ApiErrorBody
    return {
      code: body.error?.code ?? `HTTP_${response.status}`,
      message: body.error?.message ?? response.statusText,
    }
  } catch {
    return { code: `HTTP_${response.status}`, message: response.statusText || 'Request failed' }
  }
}

export type { Locale }
