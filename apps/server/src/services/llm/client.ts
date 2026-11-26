import { config } from '../../config.js'
import { logger } from '../../utils/logger.js'

export interface ChatMessageInput {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface CompleteOptions {
  signal?: AbortSignal
  temperature?: number
  maxTokens?: number
}

export interface StreamOptions extends CompleteOptions {
  onDelta: (text: string) => void
}

export interface LlmClient {
  readonly available: boolean
  readonly model: string
  /** Streams the completion, invoking `onDelta` per token and returning the full text. */
  stream(messages: ChatMessageInput[], options: StreamOptions): Promise<string>
  complete(messages: ChatMessageInput[], options?: CompleteOptions): Promise<string>
}

interface CompletionChunk {
  choices?: Array<{
    delta?: { content?: unknown }
    message?: { content?: unknown }
    finish_reason?: string | null
  }>
}

const withTimeout = (signal: AbortSignal | undefined, timeoutMs: number): AbortSignal => {
  const timeout = AbortSignal.timeout(timeoutMs)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

/**
 * Thin OpenAI-compatible client. Works with OpenAI, DeepSeek, Moonshot,
 * DashScope, SiliconFlow, vLLM, Ollama `/v1`, LiteLLM and friends.
 */
export function createLlmClient(): LlmClient {
  const { baseUrl, apiKey, model, temperature, maxTokens, timeoutMs } = config.llm
  const available = apiKey.length > 0

  const headers = (): Record<string, string> => ({
    'Content-Type': 'application/json',
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
  })

  const request = async (body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> => {
    if (!available) throw new Error('No LLM API key configured.')
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
      signal: withTimeout(signal, timeoutMs),
    })
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new Error(`LLM responded ${response.status}: ${detail.slice(0, 300)}`)
    }
    return response
  }

  return {
    available,
    model,

    async stream(messages, options) {
      const response = await request(
        {
          model,
          stream: true,
          temperature: options.temperature ?? temperature,
          max_tokens: options.maxTokens ?? maxTokens,
          messages,
        },
        options.signal,
      )
      if (!response.body) throw new Error('LLM response has no body')

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let text = ''

      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })

          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''

          for (const line of lines) {
            const trimmed = line.trim()
            if (!trimmed.startsWith('data:')) continue
            const payload = trimmed.slice(5).trim()
            if (!payload || payload === '[DONE]') continue

            try {
              const chunk = JSON.parse(payload) as CompletionChunk
              const delta = chunk.choices?.[0]?.delta?.content
              if (typeof delta === 'string' && delta.length > 0) {
                text += delta
                options.onDelta(delta)
              }
            } catch {
              logger.warn('Skipped malformed LLM chunk')
            }
          }
        }
      } finally {
        reader.releaseLock()
      }

      return text
    },

    async complete(messages, options = {}) {
      const response = await request(
        {
          model,
          stream: false,
          temperature: options.temperature ?? temperature,
          max_tokens: options.maxTokens ?? maxTokens,
          messages,
        },
        options.signal,
      )
      const body = (await response.json()) as CompletionChunk
      const content = body.choices?.[0]?.message?.content
      return typeof content === 'string' ? content : ''
    },
  }
}

let client: LlmClient | null = null

export function getLlm(): LlmClient {
  if (!client) client = createLlmClient()
  return client
}

/** Test hook. */
export function setLlm(next: LlmClient | null): void {
  client = next
}

/** Extract the first JSON object/array from a model response. */
export function parseJsonBlock<T>(raw: string): T | null {
  const trimmed = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  const start = trimmed.search(/[[{]/)
  if (start === -1) return null
  const end = Math.max(trimmed.lastIndexOf('}'), trimmed.lastIndexOf(']'))
  if (end <= start) return null
  try {
    return JSON.parse(trimmed.slice(start, end + 1)) as T
  } catch {
    return null
  }
}
