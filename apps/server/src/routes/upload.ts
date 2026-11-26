import path from 'node:path'
import { Router } from 'express'
import multer from 'multer'
import { AppError, badRequest } from '../errors.js'
import { rateLimit, requireTenantKey } from '../middleware/auth.js'
import { ALLOWED_IMAGE_TYPES, isAllowedImageType, storeChatImage, uploadLimits } from '../services/uploads.js'
import { asyncHandler } from '../utils/asyncHandler.js'

export const uploadRouter: Router = Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: uploadLimits.imageBytes, files: 1 },
})

/**
 * POST /api/uploads  (alias: /api/upload)
 * Visitor image upload. Files are stored per tenant and returned as a URL the
 * chat payload can reference.
 */
uploadRouter.post(
  '/',
  requireTenantKey,
  rateLimit(),
  upload.single('image'),
  asyncHandler(async (req, res) => {
    const file = req.file
    if (!file) throw badRequest('NO_FILE', 'Attach an image in the `image` field.')
    if (!isAllowedImageType(file.mimetype)) {
      throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', `Only ${ALLOWED_IMAGE_TYPES.join(', ')} are supported.`)
    }

    const stored = await storeChatImage(req.tenant!.id, file)
    res.status(201).json({
      file: {
        url: stored.url,
        filename: path.basename(stored.key),
        size: stored.size,
        mimeType: stored.mimeType,
      },
    })
  }),
)
