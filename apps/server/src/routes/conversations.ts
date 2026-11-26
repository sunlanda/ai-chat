import { Router } from 'express'
import { listConversations, listMessages, getConversation } from '../db/repo/conversations.js'
import { requireAdmin } from '../middleware/auth.js'
import { asyncHandler } from '../utils/asyncHandler.js'

export const conversationsRouter: Router = Router()

conversationsRouter.get(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const tenantId = req.auth!.tenantId
    const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1)
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(String(req.query.pageSize ?? '20'), 10) || 20))
    const result = listConversations(tenantId, { limit: pageSize, offset: (page - 1) * pageSize })
    res.json({ ...result, page, pageSize })
  }),
)

conversationsRouter.get(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const tenantId = req.auth!.tenantId
    const conversation = getConversation(tenantId, req.params.id)
    if (!conversation) {
      res.status(404).json({ error: { code: 'CONVERSATION_NOT_FOUND', message: 'Conversation not found.' } })
      return
    }
    res.json({ conversation, messages: listMessages(tenantId, conversation.id) })
  }),
)
