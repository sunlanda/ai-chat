import { Router } from 'express'
import { findTenantById, getSettings, updateSettings, type SettingsPatch } from '../db/repo/tenants.js'
import { tenantStats } from '../db/repo/documents.js'
import { badRequest } from '../errors.js'
import { requireAdmin } from '../middleware/auth.js'
import { newApiKey } from '../utils/id.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { updateTenantKeys } from '../db/repo/tenants.js'

export const settingsRouter: Router = Router()

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

settingsRouter.get(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const tenant = findTenantById(req.auth!.tenantId)
    if (!tenant) throw badRequest('TENANT_NOT_FOUND', 'Tenant not found.')

    const base = `${req.protocol}://${req.get('host')}`
    res.json({
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        publicKey: tenant.publicKey,
        secretKey: tenant.secretKey,
      },
      settings: getSettings(tenant.id, tenant.name),
      stats: tenantStats(tenant.id),
      embed: {
        scriptUrl: `${base}/embed/chat-widget.js`,
        apiBase: base,
        snippet: `<script src="${base}/embed/chat-widget.js" data-tenant="${tenant.publicKey}" defer></script>`,
      },
    })
  }),
)

settingsRouter.patch(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const tenantId = req.auth!.tenantId
    const body: unknown = req.body
    if (!isRecord(body)) throw badRequest('INVALID_BODY', 'Request body must be a JSON object.')

    const patch: SettingsPatch = {}

    if (typeof body.botName === 'string') {
      const name = body.botName.trim()
      if (name.length === 0 || name.length > 40) throw badRequest('INVALID_BOT_NAME', 'botName must be 1-40 chars.')
      patch.botName = name
    }
    if (typeof body.subtitle === 'string') patch.subtitle = body.subtitle.trim().slice(0, 80)
    if (typeof body.themeColor === 'string') {
      if (!/^#[0-9a-fA-F]{6}$/.test(body.themeColor)) throw badRequest('INVALID_COLOR', 'themeColor must be #rrggbb.')
      patch.themeColor = body.themeColor
    }
    if (typeof body.defaultLocale === 'string') {
      if (body.defaultLocale !== 'zh-CN' && body.defaultLocale !== 'en-US') {
        throw badRequest('INVALID_LOCALE', 'defaultLocale must be zh-CN or en-US.')
      }
      patch.defaultLocale = body.defaultLocale
    }
    if (body.systemPrompt === null || typeof body.systemPrompt === 'string') {
      patch.systemPrompt = body.systemPrompt === null ? null : body.systemPrompt.slice(0, 2_000)
    }
    if (isRecord(body.greeting)) {
      patch.greeting = {
        ...(typeof body.greeting['zh-CN'] === 'string' ? { 'zh-CN': String(body.greeting['zh-CN']).slice(0, 600) } : {}),
        ...(typeof body.greeting['en-US'] === 'string' ? { 'en-US': String(body.greeting['en-US']).slice(0, 600) } : {}),
      }
    }
    if (isRecord(body.quickReplies)) {
      const parse = (value: unknown): string[] | undefined =>
        Array.isArray(value)
          ? value
              .filter((item): item is string => typeof item === 'string')
              .map((item) => item.trim())
              .filter(Boolean)
              .slice(0, 6)
          : undefined
      patch.quickReplies = {
        ...(parse(body.quickReplies['zh-CN']) ? { 'zh-CN': parse(body.quickReplies['zh-CN'])! } : {}),
        ...(parse(body.quickReplies['en-US']) ? { 'en-US': parse(body.quickReplies['en-US'])! } : {}),
      }
    }

    res.json({ settings: updateSettings(tenantId, patch) })
  }),
)

settingsRouter.post(
  '/rotate-keys',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const tenantId = req.auth!.tenantId
    const tenant = updateTenantKeys(tenantId, newApiKey('pk'), newApiKey('sk'))
    if (!tenant) throw badRequest('TENANT_NOT_FOUND', 'Tenant not found.')
    res.json({ publicKey: tenant.publicKey, secretKey: tenant.secretKey })
  }),
)
