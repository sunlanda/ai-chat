import crypto from 'node:crypto'
import path from 'node:path'
import { config } from '../config.js'
import { AppError } from '../errors.js'
import { getStorage } from './storage/index.js'

const EXT_BY_MIME: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
}

export const ALLOWED_IMAGE_TYPES = Object.keys(EXT_BY_MIME)

export const isAllowedImageType = (mimeType: string): boolean =>
  Object.prototype.hasOwnProperty.call(EXT_BY_MIME, mimeType)

export interface StoredFile {
  url: string
  key: string
  size: number
  mimeType: string
}

/**
 * Chat images are tenant-scoped: `tenants/<tenantId>/images/<random>.<ext>`.
 * They are served back through `GET /files/*`, which works identically for the
 * local driver and for MinIO/S3 (no bucket policy required).
 */
export async function storeChatImage(tenantId: string, file: Express.Multer.File): Promise<StoredFile> {
  const ext = EXT_BY_MIME[file.mimetype]
  if (!ext) {
    throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', `Unsupported image type: ${file.mimetype}`)
  }

  const filename = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}${ext}`
  const key = `tenants/${tenantId}/images/${filename}`
  const storage = getStorage()
  await storage.put(key, file.buffer, file.mimetype)

  return { url: storage.publicUrl(key), key, size: file.size, mimeType: file.mimetype }
}

/** Knowledge originals keep the original extension so re-parsing stays faithful. */
export async function storeKnowledgeFile(
  tenantId: string,
  documentId: string,
  filename: string,
  buffer: Buffer,
  mimeType: string,
): Promise<{ key: string; size: number }> {
  const ext = path.extname(filename).toLowerCase().slice(0, 10) || '.bin'
  const key = `tenants/${tenantId}/docs/${documentId}${ext}`
  await getStorage().put(key, buffer, mimeType)
  return { key, size: buffer.byteLength }
}

export const contentTypeFor = (key: string): string => {
  const ext = path.extname(key).toLowerCase()
  const map: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.avif': 'image/avif',
    '.pdf': 'application/pdf',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.md': 'text/markdown; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
  }
  return map[ext] ?? 'application/octet-stream'
}

export const uploadLimits = {
  imageBytes: config.chat.imageUploadBytes,
  knowledgeBytes: config.ingest.maxFileBytes,
  filesPerBatch: config.ingest.maxFilesPerBatch,
}
