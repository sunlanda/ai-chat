import { Router } from 'express'
import { badRequest, isAppError } from '../errors.js'
import { findTenantById, getSettings } from '../db/repo/tenants.js'
import { login } from '../services/authService.js'
import { findUserById } from '../db/repo/tenants.js'
import { requireAdmin } from '../middleware/auth.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { tenantStats } from '../db/repo/documents.js'

export const authRouter: Router = Router()

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body: unknown = req.body
    if (!isRecord(body) || typeof body.email !== 'string' || typeof body.password !== 'string') {
      throw badRequest('INVALID_CREDENTIALS', 'Provide `email` and `password`.')
    }

    const result = login(body.email, body.password)
    if (!result) {
      res.status(401).json({
        error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' },
      })
      return
    }

    const tenant = findTenantById(result.tenantId)
    res.json({ token: result.token, user: result.user, tenant })
  }),
)

authRouter.get(
  '/me',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const auth = req.auth!
    const user = findUserById(auth.userId)
    const tenant = findTenantById(auth.tenantId)
    if (!user || !tenant) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Account no longer exists.' } })
      return
    }

    res.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug, publicKey: tenant.publicKey },
      settings: getSettings(tenant.id, tenant.name),
      stats: tenantStats(tenant.id),
    })
  }),
)

export { isAppError }
