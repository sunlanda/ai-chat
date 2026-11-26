import { Router } from 'express'
import { getStorage } from '../services/storage/index.js'
import { contentTypeFor } from '../services/uploads.js'
import { asyncHandler } from '../utils/asyncHandler.js'

export const filesRouter: Router = Router()

/**
 * GET /files/<key>
 *
 * One code path for both storage drivers (local disk and MinIO/S3), so the
 * bucket can stay private. Original knowledge documents are intentionally not
 * exposed — only tenant-uploaded images live under `.../images/`.
 */
filesRouter.get(
  '*',
  asyncHandler(async (req, res) => {
    const key = decodeURIComponent(String((req.params as Record<string, string>)[0] ?? ''))

    const forbidden = key.length === 0 || key.includes('..') || key.includes('/docs/') || key.startsWith('/')
    if (forbidden) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'File not found.' } })
      return
    }

    try {
      const buffer = await getStorage().get(key)
      res.setHeader('Content-Type', contentTypeFor(key))
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.send(buffer)
    } catch {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'File not found.' } })
    }
  }),
)
