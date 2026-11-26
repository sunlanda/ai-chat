import { createSseParser } from '@ai-chat/chat-ui'

import type {
  Conversation,
  ConversationDetail,
  DocumentChunk,
  DocumentDetail,
  IngestJob,
  KnowledgeDocument,
  LoginResponse,
  MeResponse,
  Paged,
  RetrievedChunk,
  SettingsPatch,
  SettingsResponse,
} from './types'

const TOKEN_KEY = 'ai-chat.admin.token'
/** Empty by default: the console is served by the Node server from `/admin`. */
const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? ''

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

/** ------------------------------------------------------------------ token */

export const authToken = {
  get(): string | null {
    try {
      return window.localStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  set(token: string): void {
    try {
      window.localStorage.setItem(TOKEN_KEY, token)
    } catch {
      /* private mode — the session simply will not survive a reload */
    }
  },
  clear(): void {
    try {
      window.localStorage.removeItem(TOKEN_KEY)
    } catch {
      /* ignore */
    }
  },
}

/** Notified when the server rejects the stored token, so the app can log out. */
let unauthorizedHandler: (() => void) | null = null
export const onUnauthorized = (handler: (() => void) | null): void => {
  unauthorizedHandler = handler
}

/** ----------------------------------------------------------------- request */

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  form?: FormData
  signal?: AbortSignal
  /** Skip the `Authorization` header (only used by the login call). */
  anonymous?: boolean
}

const buildUrl = (path: string): string => `${API_BASE}${path}`

async function parseError(response: Response): Promise<ApiError> {
  let code = `HTTP_${response.status}`
  let message = response.statusText || '请求失败'
  try {
    const body: unknown = await response.json()
    if (typeof body === 'object' && body !== null && 'error' in body) {
      const error = (body as { error?: { code?: string; message?: string } }).error
      if (error?.code) code = error.code
      if (error?.message) message = error.message
    }
  } catch {
    /* non-JSON body (proxy error page, 502, …) — keep the status text */
  }
  return new ApiError(response.status, code, message)
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (!options.anonymous) {
    const token = authToken.get()
    if (token) headers.Authorization = `Bearer ${token}`
  }

  let body: BodyInit | undefined
  if (options.form) {
    body = options.form
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  const response = await fetch(buildUrl(path), {
    method: options.method ?? 'GET',
    headers,
    body,
    signal: options.signal,
    credentials: 'same-origin',
  })

  if (response.status === 401 && !options.anonymous) {
    unauthorizedHandler?.()
    throw await parseError(response)
  }
  if (!response.ok) throw await parseError(response)
  if (response.status === 204) return undefined as T

  return (await response.json()) as T
}

/** -------------------------------------------------------------------- api */

export interface HealthResponse {
  status: string
  uptime: number
  env: string
  providers: { llm: string; embedding: string; vector: string; storage: string }
  vectorHealthy?: boolean
}

export const api = {
  health(signal?: AbortSignal): Promise<HealthResponse> {
    return request<HealthResponse>('/api/health', { signal, anonymous: true })
  },

  login(email: string, password: string): Promise<LoginResponse> {
    return request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
      anonymous: true,
    })
  },

  me(signal?: AbortSignal): Promise<MeResponse> {
    return request<MeResponse>('/api/auth/me', { signal })
  },

  documents: {
    list(
      params: { page?: number; pageSize?: number; status?: string; q?: string } = {},
      signal?: AbortSignal,
    ): Promise<Paged<KnowledgeDocument>> {
      const search = new URLSearchParams()
      if (params.page) search.set('page', String(params.page))
      if (params.pageSize) search.set('pageSize', String(params.pageSize))
      if (params.status) search.set('status', params.status)
      if (params.q) search.set('q', params.q)
      const suffix = search.toString()
      return request<Paged<KnowledgeDocument>>(`/api/documents${suffix ? `?${suffix}` : ''}`, { signal })
    },

    detail(id: string, signal?: AbortSignal): Promise<DocumentDetail> {
      return request<DocumentDetail>(`/api/documents/${id}`, { signal })
    },

    chunks(id: string, params: { limit?: number; offset?: number } = {}): Promise<Paged<DocumentChunk>> {
      const search = new URLSearchParams({
        limit: String(params.limit ?? 20),
        offset: String(params.offset ?? 0),
      })
      return request<Paged<DocumentChunk>>(`/api/documents/${id}/chunks?${search.toString()}`)
    },

    upload(files: File[], signal?: AbortSignal): Promise<{ documents: KnowledgeDocument[] }> {
      const form = new FormData()
      for (const file of files) form.append('files', file)
      return request<{ documents: KnowledgeDocument[] }>('/api/documents/batch', {
        method: 'POST',
        form,
        signal,
      })
    },

    relearn(id: string): Promise<{ jobId: string; documentId: string }> {
      return request<{ jobId: string; documentId: string }>(`/api/documents/${id}/relearn`, { method: 'POST' })
    },

    remove(id: string): Promise<void> {
      return request<void>(`/api/documents/${id}`, { method: 'DELETE' })
    },

    jobs(documentId?: string): Promise<{ items: IngestJob[] }> {
      const suffix = documentId ? `?documentId=${encodeURIComponent(documentId)}` : ''
      return request<{ items: IngestJob[] }>(`/api/documents/jobs${suffix}`)
    },
  },

  conversations: {
    list(params: { page?: number; pageSize?: number } = {}, signal?: AbortSignal): Promise<Paged<Conversation>> {
      const search = new URLSearchParams({
        page: String(params.page ?? 1),
        pageSize: String(params.pageSize ?? 20),
      })
      return request<Paged<Conversation>>(`/api/conversations?${search.toString()}`, { signal })
    },

    detail(id: string, signal?: AbortSignal): Promise<ConversationDetail> {
      return request<ConversationDetail>(`/api/conversations/${id}`, { signal })
    },
  },

  settings: {
    get(signal?: AbortSignal): Promise<SettingsResponse> {
      return request<SettingsResponse>('/api/settings', { signal })
    },

    update(patch: SettingsPatch): Promise<{ settings: SettingsResponse['settings'] }> {
      return request<{ settings: SettingsResponse['settings'] }>('/api/settings', { method: 'PATCH', body: patch })
    },

    rotateKeys(): Promise<{ publicKey: string; secretKey: string }> {
      return request<{ publicKey: string; secretKey: string }>('/api/settings/rotate-keys', { method: 'POST' })
    },
  },

  playground: {
    retrieve(query: string, topK: number): Promise<{ query: string; chunks: RetrievedChunk[] }> {
      return request<{ query: string; chunks: RetrievedChunk[] }>('/api/playground/retrieve', {
        method: 'POST',
        body: { query, topK },
      })
    },
  },
}

/** ---------------------------------------------------- streaming playground */

export interface PlaygroundStreamHandlers {
  onMeta?(payload: { conversationId: string; provider: string }): void
  onCitations?(items: import('./types').Citation[]): void
  onDelta?(text: string): void
  onDone?(): void
  onError?(message: string): void
}

/**
 * The console's chat debugger speaks the exact same SSE protocol the embedded
 * widget uses — that is the point: what you see here is what visitors get.
 */
export async function streamPlaygroundChat(
  payload: { message: string; locale: 'zh-CN' | 'en-US'; history?: { role: 'user' | 'assistant'; content: string }[] },
  handlers: PlaygroundStreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const token = authToken.get()
  const response = await fetch(buildUrl('/api/playground/chat'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal,
    credentials: 'same-origin',
  })

  if (!response.ok) throw await parseError(response)
  if (!response.body) throw new ApiError(500, 'NO_STREAM', '服务器没有返回事件流')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  const parser = createSseParser()

  const dispatch = (events: ReturnType<typeof parser.feed>): void => {
    for (const event of events) {
      if (!event.data) continue
      let data: unknown
      try {
        data = JSON.parse(event.data)
      } catch {
        continue
      }
      if (event.event === 'meta') handlers.onMeta?.(data as { conversationId: string; provider: string })
      else if (event.event === 'citations') handlers.onCitations?.((data as { items: import('./types').Citation[] }).items)
      else if (event.event === 'delta') handlers.onDelta?.((data as { text: string }).text)
      else if (event.event === 'error') handlers.onError?.((data as { message: string }).message)
      else if (event.event === 'done') handlers.onDone?.()
    }
  }

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      dispatch(parser.feed(decoder.decode(value, { stream: true })))
    }
    dispatch(parser.flush())
  } finally {
    reader.releaseLock()
  }
}
