import crypto from 'node:crypto'
import { config } from '../../config.js'
import {
  appendMessage,
  createConversation,
  findLatestConversationBySession,
  getConversation,
} from '../../db/repo/conversations.js'
import type { ChatPayload, Citation, RetrievedChunk, Tenant, TenantSettings } from '../../types.js'
import { newId, nowIso } from '../../utils/id.js'
import { logger } from '../../utils/logger.js'
import { sleep, tokenize } from '../../utils/text.js'
import { getLlm } from '../llm/client.js'
import type { SseStream } from '../sse.js'
import { buildMessages, extractImages, toCitations } from './prompt.js'
import { retrieve } from './retriever.js'

const SESSION_REUSE_MS = 12 * 60 * 60 * 1000

const resolveConversation = (tenantId: string, payload: ChatPayload): string => {
  if (payload.conversationId) {
    const existing = getConversation(tenantId, payload.conversationId)
    if (existing) return existing.id
  }

  const sessionId = payload.sessionId?.trim() || 'anonymous'
  const latest = findLatestConversationBySession(tenantId, sessionId)
  if (latest && Date.now() - Date.parse(latest.updatedAt) < SESSION_REUSE_MS) return latest.id

  return createConversation({
    id: newId('conv'),
    tenantId,
    sessionId,
    locale: payload.locale,
    channel: 'widget',
    createdAt: nowIso(),
  }).id
}

const NO_CONTEXT: Record<'zh-CN' | 'en-US', (question: string) => string> = {
  'zh-CN': (question) =>
    [
      `我在知识库里没有找到和「${question}」直接相关的内容。`,
      '',
      '你可以试试：',
      '- 说得更具体一些（例如带上产品型号、订单号）',
      '- 换一个关键词重新提问',
      '- 需要的话，我可以帮你转接人工客服',
    ].join('\n'),
  'en-US': (question) =>
    [
      `I couldn't find anything about "${question}" in the knowledge base.`,
      '',
      'You could:',
      '- add more detail (product model, order number)',
      '- try a different keyword',
      '- ask for a human agent',
    ].join('\n'),
}

const excerpt = (text: string, max = 260): string => {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (normalized.length <= max) return normalized
  const cut = normalized.slice(0, max)
  const boundary = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('. '), cut.lastIndexOf('\n'))
  return `${(boundary > 80 ? cut.slice(0, boundary + 1) : cut).trim()}…`
}

/**
 * Extractive fallback: no LLM configured, so we answer with the retrieved
 * source passages verbatim. Still useful (and fully offline), and it keeps the
 * "upload → learn → ask" loop demonstrable without any API key.
 */
const buildExtractiveAnswer = (
  chunks: RetrievedChunk[],
  payload: ChatPayload,
  settings: TenantSettings,
): string => {
  const locale = payload.locale
  if (chunks.length === 0) {
    return payload.message
      ? NO_CONTEXT[locale](payload.message)
      : locale === 'zh-CN'
        ? '我收到了图片，不过目前还需要你用文字描述一下具体问题，我才能查资料。'
        : 'I received the image, but please describe the issue in text so I can look it up.'
  }

  const top = chunks.slice(0, 2)
  if (locale === 'zh-CN') {
    const body = top
      .map((chunk, index) => {
        const chapter = chunk.chapterTitle ? `的「${chunk.chapterTitle}」` : ''
        return `**${index + 1}. 来自《${chunk.documentTitle}》${chapter}**\n\n> ${excerpt(chunk.content)}`
      })
      .join('\n\n')
    return `${body}\n\n以上内容摘自知识库原文。如果还需要更具体的说明，可以告诉我型号或使用场景。`
  }

  const body = top
    .map((chunk, index) => {
      const chapter = chunk.chapterTitle ? ` · ${chunk.chapterTitle}` : ''
      return `**${index + 1}. From "${chunk.documentTitle}"${chapter}**\n\n> ${excerpt(chunk.content)}`
    })
    .join('\n\n')
  return `${body}\n\nExcerpted from the knowledge base. Tell me the model or use case if you need more detail.`
}

export interface RagAnswerInput {
  tenant: Tenant
  settings: TenantSettings
  payload: ChatPayload
  signal?: AbortSignal
}

export interface RagAnswerResult {
  messageId: string
  conversationId: string
  answer: string
  citations: Citation[]
  provider: 'llm' | 'extractive'
}

/**
 * One assistant turn:
 *   meta → citations → deltas → (images) → done
 *
 * Retrieval failures degrade to a "not found" answer instead of a broken
 * stream — the visitor should never see an error page.
 */
export async function streamRagAnswer(input: RagAnswerInput, stream: SseStream): Promise<RagAnswerResult> {
  const { tenant, settings, payload } = input
  const conversationId = resolveConversation(tenant.id, payload)
  const messageId = crypto.randomUUID()
  const llm = getLlm()
  const provider: RagAnswerResult['provider'] = llm.available ? 'llm' : 'extractive'

  stream.send('meta', {
    messageId,
    conversationId,
    createdAt: nowIso(),
    locale: payload.locale,
    provider,
  })

  appendMessage({
    id: newId('msg'),
    conversationId,
    tenantId: tenant.id,
    role: 'user',
    content: payload.message || '[image]',
    createdAt: nowIso(),
  })

  let chunks: RetrievedChunk[] = []
  try {
    chunks = await retrieve({
      tenantId: tenant.id,
      query: payload.message,
      signal: input.signal,
    })
  } catch (error) {
    logger.warn(`Retrieval failed: ${(error as Error).message}`)
  }

  const citations = toCitations(chunks)
  if (citations.length > 0) stream.send('citations', { items: citations })

  let answer = ''
  let finishReason: 'stop' | 'aborted' | 'error' = 'stop'

  try {
    if (provider === 'llm') {
      const messages = buildMessages({
        settings,
        locale: payload.locale,
        question: payload.message,
        chunks,
        history: payload.history,
        imageCount: payload.images.length,
      })
      answer = await llm.stream(messages, {
        signal: input.signal,
        temperature: config.llm.temperature,
        onDelta: (text) => stream.send('delta', { text }),
      })
    } else {
      answer = buildExtractiveAnswer(chunks, payload, settings)
      for (const token of tokenize(answer)) {
        if (stream.closed) break
        stream.send('delta', { text: token })
        if (config.chat.mockDelayMs > 0) await sleep(config.chat.mockDelayMs)
      }
    }

    for (const image of extractImages(chunks)) {
      if (stream.closed) break
      stream.send('image', { url: image.url, alt: image.alt })
    }

    if (stream.closed) finishReason = 'aborted'
  } catch (error) {
    if (stream.closed) {
      finishReason = 'aborted'
    } else {
      finishReason = 'error'
      logger.error(`Answer stream failed: ${(error as Error).message}`)
      stream.send('error', {
        code: 'LLM_FAILED',
        message:
          payload.locale === 'zh-CN'
            ? '抱歉，服务暂时不可用，请稍后再试。'
            : 'Sorry, the assistant is temporarily unavailable. Please try again.',
      })
    }
  }

  if (answer.trim()) {
    appendMessage({
      id: newId('msg'),
      conversationId,
      tenantId: tenant.id,
      role: 'assistant',
      content: answer,
      citations,
      createdAt: nowIso(),
    })
  }

  stream.send('done', { messageId, finishReason })
  return { messageId, conversationId, answer, citations, provider }
}
