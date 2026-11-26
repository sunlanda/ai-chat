import { Router } from 'express'
import { getSettings } from '../db/repo/tenants.js'
import { isAppError } from '../errors.js'
import { rateLimit, requireTenantKey } from '../middleware/auth.js'
import { streamRagAnswer } from '../services/rag/answer.js'
import { openSseStream } from '../services/sse.js'
import { parseChatPayload } from '../validation/chat.js'

export const chatRouter: Router = Router()

/**
 * POST /api/public/chat  (alias: POST /api/chat)
 *
 * Server-Sent Events, one assistant turn:
 *   event: meta      -> { messageId, conversationId, createdAt, locale, provider }
 *   event: citations -> { items: [{ index, documentId, documentTitle, chapterTitle, snippet, score }] }
 *   event: delta     -> { text }                       (repeated)
 *   event: image     -> { url, alt, width?, height? }  (knowledge illustrations)
 *   event: error     -> { code, message }
 *   event: done      -> { messageId, finishReason }
 *
 * POST (not EventSource's GET) because a chat turn carries history and image
 * references; the browser reads the body with fetch + ReadableStream, which
 * also gives us cancellation for free.
 */
chatRouter.post(
  '/',
  requireTenantKey,
  rateLimit(),
  async (req, res) => {
    let payload
    try {
      payload = parseChatPayload(req.body)
    } catch (error) {
      if (isAppError(error)) {
        res.status(error.status).json({ error: { code: error.code, message: error.message } })
        return
      }
      throw error
    }

    const tenant = req.tenant!
    const settings = getSettings(tenant.id, tenant.name)
    const stream = openSseStream(req, res)

    const controller = new AbortController()
    res.on('close', () => controller.abort())

    try {
      await streamRagAnswer({ tenant, settings, payload, signal: controller.signal }, stream)
    } finally {
      stream.close()
    }
  },
)
