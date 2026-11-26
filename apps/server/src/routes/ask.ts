import { Router } from 'express'
import { findTenantById, getSettings } from '../db/repo/tenants.js'
import { rateLimit, requireSecretKey } from '../middleware/auth.js'
import { streamRagAnswer } from '../services/rag/answer.js'
import type { SseStream } from '../services/sse.js'
import type { Citation } from '../types.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { badRequest } from '../errors.js'
import { parseChatPayload } from '../validation/chat.js'

export const askRouter: Router = Router()

/**
 * Collects SSE events instead of writing them to a socket, so the streaming
 * pipeline can be reused for a plain JSON API.
 */
const createCollector = (): {
  stream: SseStream
  text: () => string
  citations: () => Citation[]
  conversationId: () => string
} => {
  let text = ''
  let citations: Citation[] = []
  let conversationId = ''

  const stream: SseStream = {
    get closed() {
      return false
    },
    send(event, data) {
      const payload = data as Record<string, unknown>
      if (event === 'delta' && typeof payload.text === 'string') text += payload.text
      if (event === 'citations' && Array.isArray(payload.items)) citations = payload.items as Citation[]
      if (event === 'meta' && typeof payload.conversationId === 'string') conversationId = payload.conversationId
    },
    comment() {
      // no-op
    },
    close() {
      // no-op
    },
  }

  return { stream, text: () => text, citations: () => citations, conversationId: () => conversationId }
}

/**
 * POST /api/v1/ask
 *
 * Server-to-server question answering (no streaming): the endpoint behind
 * `X-Secret-Key`. Useful for wiring the same knowledge base into a help centre,
 * a Slack bot or an internal tool.
 */
askRouter.post(
  '/ask',
  requireSecretKey,
  rateLimit(),
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    if (typeof body.question === 'string' && body.message === undefined) {
      body.message = body.question
    }

    const payload = parseChatPayload(body)
    const tenant = findTenantById(req.tenant!.id)
    if (!tenant) throw badRequest('TENANT_NOT_FOUND', 'Tenant not found.')

    const collector = createCollector()
    const result = await streamRagAnswer(
      { tenant, settings: getSettings(tenant.id, tenant.name), payload },
      collector.stream,
    )

    res.json({
      answer: collector.text(),
      citations: collector.citations(),
      conversationId: collector.conversationId(),
      messageId: result.messageId,
      provider: result.provider,
    })
  }),
)
