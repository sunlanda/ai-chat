import type { ChatCitation, ChatRequestPayload, ChatStreamEvent } from '../types/chat'
import { apiUrl, readApiError, tenantHeaders } from './api'
import { createSseParser, type SseEvent } from './sse'

export class ChatRequestError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ChatRequestError'
    this.status = status
    this.code = code
  }
}

export const isAbortError = (error: unknown): boolean =>
  error instanceof DOMException
    ? error.name === 'AbortError'
    : error instanceof Error && (error.name === 'AbortError' || error.message === 'aborted')

const toCitations = (value: unknown): ChatCitation[] => {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => item as Record<string, unknown>)
    .filter((item) => item !== null && typeof item === 'object')
    .map((item, index) => ({
      index: typeof item.index === 'number' ? item.index : index + 1,
      documentId: String(item.documentId ?? ''),
      documentTitle: String(item.documentTitle ?? ''),
      chapterTitle: typeof item.chapterTitle === 'string' ? item.chapterTitle : null,
      snippet: String(item.snippet ?? ''),
      score: typeof item.score === 'number' ? item.score : 0,
    }))
    .filter((citation) => citation.documentTitle.length > 0)
}

const toStreamEvent = (event: SseEvent): ChatStreamEvent | null => {
  let payload: unknown
  try {
    payload = JSON.parse(event.data)
  } catch {
    return null
  }
  if (typeof payload !== 'object' || payload === null) return null
  const data = payload as Record<string, unknown>

  switch (event.event) {
    case 'meta':
      return {
        type: 'meta',
        messageId: String(data.messageId ?? ''),
        conversationId: String(data.conversationId ?? ''),
        provider: data.provider === 'llm' ? 'llm' : 'extractive',
      }
    case 'citations':
      return { type: 'citations', items: toCitations(data.items) }
    case 'delta':
      return typeof data.text === 'string' && data.text.length > 0
        ? { type: 'delta', text: data.text }
        : null
    case 'image':
      return typeof data.url === 'string'
        ? {
            type: 'image',
            url: data.url,
            alt: typeof data.alt === 'string' ? data.alt : undefined,
            width: typeof data.width === 'number' ? data.width : undefined,
            height: typeof data.height === 'number' ? data.height : undefined,
          }
        : null
    case 'error':
      return {
        type: 'error',
        code: typeof data.code === 'string' ? data.code : 'UNKNOWN',
        message: typeof data.message === 'string' ? data.message : 'Stream error',
      }
    case 'done':
      return {
        type: 'done',
        finishReason:
          data.finishReason === 'aborted' || data.finishReason === 'error' ? data.finishReason : 'stop',
      }
    default:
      return null
  }
}

export interface StreamChatOptions {
  signal?: AbortSignal
  onEvent: (event: ChatStreamEvent) => void
}

/**
 * POST the turn and consume the SSE response incrementally.
 * Resolves when the stream ends; throws on transport or HTTP errors.
 */
export async function streamChat(payload: ChatRequestPayload, options: StreamChatOptions): Promise<void> {
  const response = await fetch(apiUrl('/api/public/chat'), {
    method: 'POST',
    headers: tenantHeaders({
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    }),
    body: JSON.stringify(payload),
    signal: options.signal,
  })

  if (!response.ok) {
    const error = await readApiError(response)
    throw new ChatRequestError(response.status, error.code, error.message)
  }
  if (!response.body) {
    throw new ChatRequestError(response.status, 'NO_STREAM', 'This browser cannot read streaming responses.')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  const parser = createSseParser()

  const emit = (events: SseEvent[]): void => {
    for (const raw of events) {
      const parsed = toStreamEvent(raw)
      if (parsed) options.onEvent(parsed)
    }
  }

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      emit(parser.feed(decoder.decode(value, { stream: true })))
    }
    emit(parser.feed(decoder.decode()))
    emit(parser.flush())
  } finally {
    reader.releaseLock()
  }
}
