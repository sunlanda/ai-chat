import { Router } from 'express'
import multer from 'multer'
import { findTenantById, getSettings } from '../db/repo/tenants.js'
import { badRequest } from '../errors.js'
import { rateLimit, requireAdmin, requireTenantKey } from '../middleware/auth.js'
import { streamRagAnswer } from '../services/rag/answer.js'
import { retrieve } from '../services/rag/retriever.js'
import { openSseStream } from '../services/sse.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { parseChatPayload } from '../validation/chat.js'

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
})

export const playgroundRouter: Router = Router()

/**
 * POST /api/playground/retrieve — retrieval-only debugging from the console.
 * Shows exactly which chunks (and scores) would feed the model.
 */
playgroundRouter.post(
  '/retrieve',
  requireAdmin,
  upload.none(),
  asyncHandler(async (req, res) => {
    const body = req.body as { query?: unknown; topK?: unknown }
    const query = typeof body.query === 'string' ? body.query.trim() : ''
    if (!query) throw badRequest('EMPTY_QUERY', 'Provide a `query` string.')

    const topK = Math.min(20, Math.max(1, Number.parseInt(String(body.topK ?? 6), 10) || 6))
    const chunks = await retrieve({ tenantId: req.auth!.tenantId, query, topK, minScore: 0 })
    res.json({ query, chunks })
  }),
)

/** POST /api/playground/chat — same SSE pipeline the widget uses, but authenticated. */
playgroundRouter.post('/chat', requireAdmin, rateLimit(), async (req, res) => {
  let payload
  try {
    payload = parseChatPayload(req.body)
  } catch (error) {
    const status = (error as { status?: number }).status ?? 400
    const code = (error as { code?: string }).code ?? 'INVALID_BODY'
    res.status(status).json({ error: { code, message: (error as Error).message } })
    return
  }

  const tenant = findTenantById(req.auth!.tenantId)
  if (!tenant) {
    res.status(404).json({ error: { code: 'TENANT_NOT_FOUND', message: 'Tenant not found.' } })
    return
  }

  const stream = openSseStream(req, res)
  const controller = new AbortController()
  res.on('close', () => controller.abort())

  try {
    await streamRagAnswer(
      { tenant, settings: getSettings(tenant.id, tenant.name), payload, signal: controller.signal },
      stream,
    )
  } finally {
    stream.close()
  }
})

/** POST /api/playground/chat — kept as POST only; the widget endpoint proxies tenants. */
export const playgroundTenantRouter: Router = Router()

playgroundTenantRouter.post('/', requireTenantKey, async (_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Use /api/public/chat.' } })
})
