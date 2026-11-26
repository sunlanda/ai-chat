import { Router } from 'express'
import multer from 'multer'
import { getDocument, insertDocument, deleteDocument, listChunks, listDocuments, listJobs, markDocumentQueued } from '../db/repo/documents.js'
import { AppError, badRequest } from '../errors.js'
import { requireAdmin } from '../middleware/auth.js'
import { detectKind } from '../services/ingest/extract.js'
import { ingestQueue } from '../services/ingest/queue.js'
import { getStorage } from '../services/storage/index.js'
import { getVectorStore } from '../services/vector/index.js'
import { storeKnowledgeFile, uploadLimits } from '../services/uploads.js'
import type { DocumentStatus } from '../types.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { newId, nowIso } from '../utils/id.js'

export const documentsRouter: Router = Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: uploadLimits.knowledgeBytes, files: uploadLimits.filesPerBatch },
  fileFilter: (_req, file, callback) => {
    try {
      detectKind(file.originalname, file.mimetype)
      callback(null, true)
    } catch (error) {
      callback(error instanceof Error ? error : new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Unsupported file'))
    }
  },
})

const STATUSES: readonly DocumentStatus[] = [
  'queued',
  'extracting',
  'chunking',
  'summarizing',
  'embedding',
  'ready',
  'failed',
]

const titleFromFilename = (filename: string): string => {
  const base = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim()
  return base.length > 0 ? base.slice(0, 120) : '未命名文档'
}

documentsRouter.get(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const tenantId = req.auth!.tenantId
    const status = typeof req.query.status === 'string' ? req.query.status : undefined
    if (status && !STATUSES.includes(status as DocumentStatus)) {
      throw badRequest('INVALID_STATUS', `Unknown status "${status}".`)
    }

    const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1)
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(String(req.query.pageSize ?? '20'), 10) || 20))

    const result = listDocuments({
      tenantId,
      status: status as DocumentStatus | undefined,
      query: typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q.trim() : undefined,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    })

    res.json({ items: result.items, total: result.total, page, pageSize })
  }),
)

/**
 * POST /api/documents/batch
 * Accepts up to 20 PDF/DOCX/MD/TXT files in one multipart request, stores the
 * originals, creates a document row per file and queues the learning pipeline.
 */
documentsRouter.post(
  '/batch',
  requireAdmin,
  upload.array('files', uploadLimits.filesPerBatch),
  asyncHandler(async (req, res) => {
    const tenantId = req.auth!.tenantId
    const files = (req.files as Express.Multer.File[] | undefined) ?? []
    if (files.length === 0) {
      throw badRequest('NO_FILES', 'Attach at least one file in the `files` field.')
    }

    const created = []
    for (const file of files) {
      const id = newId('doc')
      const { key, size } = await storeKnowledgeFile(
        tenantId,
        id,
        file.originalname,
        file.buffer,
        file.mimetype,
      )
      const document = insertDocument({
        id,
        tenantId,
        title: titleFromFilename(file.originalname),
        filename: file.originalname,
        mime: file.mimetype,
        size,
        storageKey: key,
        createdAt: nowIso(),
      })
      ingestQueue.enqueue(id, tenantId)
      created.push(document)
    }

    res.status(202).json({ documents: created })
  }),
)

documentsRouter.get(
  '/jobs',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const tenantId = req.auth!.tenantId
    const documentId = typeof req.query.documentId === 'string' ? req.query.documentId : undefined
    res.json({ items: listJobs(tenantId, documentId) })
  }),
)

documentsRouter.get(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const tenantId = req.auth!.tenantId
    const document = getDocument(tenantId, req.params.id)
    if (!document) {
      res.status(404).json({ error: { code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' } })
      return
    }

    const chunks = listChunks(tenantId, document.id, { limit: 3, offset: 0 })
    res.json({ document, previewChunks: chunks.items, jobs: listJobs(tenantId, document.id) })
  }),
)

documentsRouter.get(
  '/:id/chunks',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const tenantId = req.auth!.tenantId
    const document = getDocument(tenantId, req.params.id)
    if (!document) {
      res.status(404).json({ error: { code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' } })
      return
    }

    const limit = Math.min(50, Math.max(1, Number.parseInt(String(req.query.limit ?? '20'), 10) || 20))
    const offset = Math.max(0, Number.parseInt(String(req.query.offset ?? '0'), 10) || 0)
    res.json(listChunks(tenantId, document.id, { limit, offset }))
  }),
)

documentsRouter.post(
  '/:id/relearn',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const tenantId = req.auth!.tenantId
    const document = getDocument(tenantId, req.params.id)
    if (!document) {
      res.status(404).json({ error: { code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' } })
      return
    }
    if (document.status === 'queued' || document.status === 'extracting') {
      res.status(409).json({ error: { code: 'ALREADY_RUNNING', message: 'This document is already being learned.' } })
      return
    }

    markDocumentQueued(tenantId, document.id)
    const jobId = ingestQueue.enqueue(document.id, tenantId)
    res.status(202).json({ jobId, documentId: document.id })
  }),
)

documentsRouter.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const tenantId = req.auth!.tenantId
    const document = getDocument(tenantId, req.params.id)
    if (!document) {
      res.status(404).json({ error: { code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' } })
      return
    }

    await getVectorStore()
      .deleteDocument(tenantId, document.id)
      .catch(() => undefined)
    await getStorage()
      .delete(document.storageKey)
      .catch(() => undefined)
    deleteDocument(tenantId, document.id)

    res.status(204).end()
  }),
)
