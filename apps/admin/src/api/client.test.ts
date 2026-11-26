import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, api, authToken, onUnauthorized, streamPlaygroundChat } from './client'

const encoder = new TextEncoder()

const sseFrame = (event: string, data: unknown): string => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`

const streamResponse = (frames: string[]): Response =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        frames.forEach((frame) => controller.enqueue(encoder.encode(frame)))
        controller.close()
      },
    }),
    { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
  )

const jsonResponse = (payload: unknown, status = 200): Response =>
  new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } })

interface Call {
  url: string
  init: RequestInit | undefined
}

const stubFetch = (handler: (call: Call) => Response): Call[] => {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const call = { url: String(input), init }
      calls.push(call)
      return handler(call)
    }),
  )
  return calls
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  onUnauthorized(null)
})

describe('authToken', () => {
  it('round-trips a token through localStorage', () => {
    expect(authToken.get()).toBeNull()
    authToken.set('v1.payload.sig')
    expect(authToken.get()).toBe('v1.payload.sig')
    authToken.clear()
    expect(authToken.get()).toBeNull()
  })
})

describe('request wrapper', () => {
  it('attaches the bearer token to admin calls', async () => {
    authToken.set('token-123')
    const calls = stubFetch(() => jsonResponse({ items: [], total: 0 }))

    await api.documents.list({ page: 2, pageSize: 10, q: '退货' })

    const [call] = calls
    expect(call!.url).toBe('/api/documents?page=2&pageSize=10&q=%E9%80%80%E8%B4%A7')
    expect((call!.init?.headers as Record<string, string>).Authorization).toBe('Bearer token-123')
  })

  it('does not attach a token to the login call', async () => {
    authToken.set('token-123')
    const calls = stubFetch(() => jsonResponse({ token: 'new', user: {}, tenant: {} }))

    await api.login('admin@example.com', 'secret')

    const [call] = calls
    expect(call!.url).toBe('/api/auth/login')
    expect((call!.init?.headers as Record<string, string>).Authorization).toBeUndefined()
    expect(call!.init?.body).toBe(JSON.stringify({ email: 'admin@example.com', password: 'secret' }))
  })

  it('maps a JSON error body to an ApiError', async () => {
    stubFetch(() => jsonResponse({ error: { code: 'INVALID_CREDENTIALS', message: '密码错误' } }, 401))

    await expect(api.login('a@b.c', 'x')).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: '密码错误',
    })
  })

  it('keeps the status text when the body is not JSON', async () => {
    stubFetch(() => new Response('<html>bad gateway</html>', { status: 502, statusText: 'Bad Gateway' }))

    await expect(api.settings.get()).rejects.toBeInstanceOf(ApiError)
  })

  it('notifies the app when the stored token is rejected', async () => {
    const onReject = vi.fn()
    onUnauthorized(onReject)
    authToken.set('expired')
    stubFetch(() => jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'expired' } }, 401))

    await expect(api.me()).rejects.toMatchObject({ status: 401 })
    expect(onReject).toHaveBeenCalledTimes(1)
  })

  it('returns undefined for 204 responses', async () => {
    stubFetch(() => new Response(null, { status: 204 }))

    await expect(api.documents.remove('doc_1')).resolves.toBeUndefined()
  })

  it('uploads files as multipart form data', async () => {
    const calls = stubFetch(() => jsonResponse({ documents: [] }, 202))
    const file = new File([new Uint8Array([1, 2, 3])], 'a.md', { type: 'text/markdown' })

    await api.documents.upload([file])

    const [call] = calls
    expect(call!.init?.body).toBeInstanceOf(FormData)
    expect((call!.init?.headers as Record<string, string>)['Content-Type']).toBeUndefined()
    expect((call!.init?.body as FormData).getAll('files')).toHaveLength(1)
  })

  it('serialises settings patches as JSON PATCH', async () => {
    const calls = stubFetch(() => jsonResponse({ settings: {} }))

    await api.settings.update({ botName: '小星', systemPrompt: null })

    const [call] = calls
    expect(call!.init?.method).toBe('PATCH')
    expect(call!.init?.body).toBe(JSON.stringify({ botName: '小星', systemPrompt: null }))
  })
})

describe('streamPlaygroundChat', () => {
  it('dispatches meta, citations, deltas and done in order', async () => {
    stubFetch(() =>
      streamResponse([
        sseFrame('meta', { conversationId: 'conv_1', provider: 'extractive' }),
        sseFrame('citations', { items: [{ index: 1, documentTitle: '手册' }] }),
        sseFrame('delta', { text: '续航' }),
        sseFrame('delta', { text: '38 小时' }),
        sseFrame('done', { messageId: 'm1' }),
      ]),
    )

    const events: string[] = []
    let answer = ''
    let provider = ''
    let citations = 0

    await streamPlaygroundChat(
      { message: '续航多久', locale: 'zh-CN' },
      {
        onMeta: (meta) => {
          provider = meta.provider
          events.push('meta')
        },
        onCitations: (items) => {
          citations = items.length
          events.push('citations')
        },
        onDelta: (text) => {
          answer += text
          events.push('delta')
        },
        onDone: () => events.push('done'),
      },
    )

    expect(events).toEqual(['meta', 'citations', 'delta', 'delta', 'done'])
    expect(answer).toBe('续航38 小时')
    expect(provider).toBe('extractive')
    expect(citations).toBe(1)
  })

  it('sends the admin token and the conversation history', async () => {
    authToken.set('token-abc')
    const calls = stubFetch(() => streamResponse([sseFrame('done', {})]))

    await streamPlaygroundChat(
      { message: '那保修呢？', locale: 'zh-CN', history: [{ role: 'user', content: '续航多久' }] },
      {},
    )

    const [call] = calls
    expect(call!.url).toBe('/api/playground/chat')
    expect((call!.init?.headers as Record<string, string>).Authorization).toBe('Bearer token-abc')
    expect(JSON.parse(String(call!.init?.body))).toEqual({
      message: '那保修呢？',
      locale: 'zh-CN',
      history: [{ role: 'user', content: '续航多久' }],
    })
  })

  it('reports server errors through ApiError', async () => {
    stubFetch(() => jsonResponse({ error: { code: 'EMPTY_MESSAGE', message: '消息不能为空' } }, 400))

    await expect(streamPlaygroundChat({ message: '', locale: 'zh-CN' }, {})).rejects.toMatchObject({
      status: 400,
      code: 'EMPTY_MESSAGE',
    })
  })
})
