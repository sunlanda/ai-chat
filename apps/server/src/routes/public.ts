import { Router } from 'express'
import { getSettings } from '../db/repo/tenants.js'
import { hasLlm } from '../config.js'
import { requireTenantKey } from '../middleware/auth.js'
import { asyncHandler } from '../utils/asyncHandler.js'

export const publicRouter: Router = Router()

/**
 * GET /api/public/config
 *
 * Bootstrap call made by the embeddable widget: given the public tenant key it
 * returns the branding, greeting and quick replies configured in the console.
 * Nothing sensitive is exposed here — no documents, no statistics.
 */
publicRouter.get(
  '/config',
  requireTenantKey,
  asyncHandler(async (req, res) => {
    const tenant = req.tenant!
    const settings = getSettings(tenant.id, tenant.name)

    res.setHeader('Cache-Control', 'public, max-age=60')
    res.json({
      tenant: { id: tenant.id, name: tenant.name, publicKey: tenant.publicKey },
      settings: {
        botName: settings.botName,
        subtitle: settings.subtitle,
        greeting: settings.greeting,
        themeColor: settings.themeColor,
        quickReplies: settings.quickReplies,
        defaultLocale: settings.defaultLocale,
      },
      features: { streaming: true, citations: true, images: true, llm: hasLlm() },
    })
  }),
)
