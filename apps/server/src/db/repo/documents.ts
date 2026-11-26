import { getDb, jsonParse, transaction } from '../index.js'
import type {
  ChapterSummary,
  Chunk,
  DocumentStatus,
  KnowledgeDocument,
  Locale,
} from '../../types.js'

interface DocumentRow {
  id: string
  tenant_id: string
  title: string
  filename: string
  mime: string
  size: number
  storage_key: string
  status: string
  progress: number
  error: string | null
  category: string | null
  tags: string
  language: string | null
  page_count: number
  char_count: number
  chunk_count: number
  summary: string | null
  chapters: string
  created_at: string
  updated_at: string
}

interface ChunkRow {
  id: string
  tenant_id: string
  document_id: string
  chapter_index: number
  chunk_index: number
  heading: string | null
  content: string
  tokens: number
}

export interface JobRow {
  id: string
  tenant_id: string
  document_id: string
  type: string
  status: string
  progress: number
  message: string | null
  error: string | null
  created_at: string
  updated_at: string
}

const mapDocument = (row: DocumentRow): KnowledgeDocument => ({
  id: row.id,
  tenantId: row.tenant_id,
  title: row.title,
  filename: row.filename,
  mime: row.mime,
  size: row.size,
  storageKey: row.storage_key,
  status: row.status as DocumentStatus,
  progress: row.progress,
  error: row.error,
  category: row.category,
  tags: jsonParse<string[]>(row.tags, []),
  language: (row.language as Locale | null) ?? null,
  pageCount: row.page_count,
  charCount: row.char_count,
  chunkCount: row.chunk_count,
  summary: row.summary,
  chapters: jsonParse<ChapterSummary[]>(row.chapters, []),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapChunk = (row: ChunkRow): Chunk => ({
  id: row.id,
  tenantId: row.tenant_id,
  documentId: row.document_id,
  chapterIndex: row.chapter_index,
  chunkIndex: row.chunk_index,
  heading: row.heading,
  content: row.content,
  tokens: row.tokens,
})

/** camelCase patch keys → snake_case columns. Anything else is ignored. */
const PATCH_COLUMNS: Record<string, string> = {
  title: 'title',
  status: 'status',
  progress: 'progress',
  error: 'error',
  category: 'category',
  language: 'language',
  pageCount: 'page_count',
  charCount: 'char_count',
  chunkCount: 'chunk_count',
  summary: 'summary',
}

export interface NewDocument {
  id: string
  tenantId: string
  title: string
  filename: string
  mime: string
  size: number
  storageKey: string
  createdAt: string
}

export function insertDocument(doc: NewDocument): KnowledgeDocument {
  getDb()
    .prepare(
      `INSERT INTO documents
        (id, tenant_id, title, filename, mime, size, storage_key, status, progress,
         tags, page_count, char_count, chunk_count, chapters, created_at, updated_at)
       VALUES
        (@id, @tenantId, @title, @filename, @mime, @size, @storageKey, 'queued', 0,
         '[]', 0, 0, 0, '[]', @createdAt, @createdAt)`,
    )
    .run(doc)
  return getDocument(doc.tenantId, doc.id)!
}

export function getDocument(tenantId: string, id: string): KnowledgeDocument | null {
  const row = getDb()
    .prepare('SELECT * FROM documents WHERE id = ? AND tenant_id = ?')
    .get(id, tenantId) as DocumentRow | undefined
  return row ? mapDocument(row) : null
}

export interface DocumentPatch {
  title?: string
  status?: DocumentStatus
  progress?: number
  error?: string | null
  category?: string | null
  language?: Locale | null
  pageCount?: number
  charCount?: number
  chunkCount?: number
  summary?: string | null
  tags?: string[]
  chapters?: ChapterSummary[]
}

export function updateDocument(tenantId: string, id: string, patch: DocumentPatch): void {
  const sets: string[] = []
  const params: Record<string, unknown> = { id, tenantId, updatedAt: new Date().toISOString() }

  for (const [key, column] of Object.entries(PATCH_COLUMNS)) {
    const value = (patch as Record<string, unknown>)[key]
    if (value === undefined) continue
    sets.push(`${column} = @${key}`)
    params[key] = value
  }
  if (patch.tags !== undefined) {
    sets.push('tags = @tags')
    params.tags = JSON.stringify(patch.tags)
  }
  if (patch.chapters !== undefined) {
    sets.push('chapters = @chapters')
    params.chapters = JSON.stringify(patch.chapters)
  }
  if (sets.length === 0) return

  getDb()
    .prepare(`UPDATE documents SET ${sets.join(', ')}, updated_at = @updatedAt WHERE id = @id AND tenant_id = @tenantId`)
    .run(params)
}

export function deleteDocument(tenantId: string, id: string): boolean {
  const result = getDb()
    .prepare('DELETE FROM documents WHERE id = ? AND tenant_id = ?')
    .run(id, tenantId)
  return result.changes > 0
}

export interface ListDocumentsOptions {
  tenantId: string
  status?: DocumentStatus
  query?: string
  limit?: number
  offset?: number
}

export function listDocuments(options: ListDocumentsOptions): { items: KnowledgeDocument[]; total: number } {
  const where = ['tenant_id = @tenantId']
  const params: Record<string, unknown> = {
    tenantId: options.tenantId,
    limit: options.limit ?? 20,
    offset: options.offset ?? 0,
  }
  if (options.status) {
    where.push('status = @status')
    params.status = options.status
  }
  if (options.query) {
    where.push('(title LIKE @like OR filename LIKE @like OR IFNULL(category, \'\') LIKE @like)')
    params.like = `%${options.query}%`
  }
  const clause = where.join(' AND ')

  const rows = getDb()
    .prepare(`SELECT * FROM documents WHERE ${clause} ORDER BY created_at DESC LIMIT @limit OFFSET @offset`)
    .all(params) as DocumentRow[]
  const total = (getDb().prepare(`SELECT COUNT(*) AS total FROM documents WHERE ${clause}`).get(params) as {
    total: number
  }).total

  return { items: rows.map(mapDocument), total }
}

export function listStaleQueued(limit = 20): KnowledgeDocument[] {
  const rows = getDb()
    .prepare(`SELECT * FROM documents WHERE status = 'queued' ORDER BY created_at ASC LIMIT ?`)
    .all(limit) as DocumentRow[]
  return rows.map(mapDocument)
}

export interface TenantStats {
  documents: number
  ready: number
  processing: number
  failed: number
  chunks: number
  conversations: number
  messages: number
}

export function tenantStats(tenantId: string): TenantStats {
  const doc = getDb()
    .prepare(
      `SELECT
         COUNT(*) AS documents,
         SUM(CASE WHEN status = 'ready' THEN 1 ELSE 0 END) AS ready,
         SUM(CASE WHEN status IN ('queued','extracting','chunking','summarizing','embedding') THEN 1 ELSE 0 END) AS processing,
         SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
         IFNULL(SUM(chunk_count), 0) AS chunks
       FROM documents WHERE tenant_id = ?`,
    )
    .get(tenantId) as Record<string, number | null>
  const conv = getDb()
    .prepare('SELECT COUNT(*) AS conversations FROM conversations WHERE tenant_id = ?')
    .get(tenantId) as { conversations: number }
  const msg = getDb()
    .prepare('SELECT COUNT(*) AS messages FROM messages WHERE tenant_id = ?')
    .get(tenantId) as { messages: number }

  return {
    documents: doc.documents ?? 0,
    ready: doc.ready ?? 0,
    processing: doc.processing ?? 0,
    failed: doc.failed ?? 0,
    chunks: doc.chunks ?? 0,
    conversations: conv.conversations,
    messages: msg.messages,
  }
}

/** -------------------------------------------------------------------- chunks */

export interface NewChunk {
  id: string
  tenantId: string
  documentId: string
  chapterIndex: number
  chunkIndex: number
  heading: string | null
  content: string
  tokens: number
  createdAt: string
}

export function replaceChunks(tenantId: string, documentId: string, chunks: NewChunk[]): void {
  const db = getDb()
  const insert = db.prepare(
    `INSERT INTO chunks (id, tenant_id, document_id, chapter_index, chunk_index, heading, content, tokens, created_at)
     VALUES (@id, @tenantId, @documentId, @chapterIndex, @chunkIndex, @heading, @content, @tokens, @createdAt)`,
  )
  transaction(() => {
    db.prepare('DELETE FROM chunks WHERE document_id = ? AND tenant_id = ?').run(documentId, tenantId)
    for (const chunk of chunks) insert.run(chunk)
  })
}

export function listChunks(
  tenantId: string,
  documentId: string,
  options: { limit?: number; offset?: number } = {},
): { items: Chunk[]; total: number } {
  const limit = options.limit ?? 20
  const offset = options.offset ?? 0
  const rows = getDb()
    .prepare(
      `SELECT * FROM chunks WHERE document_id = ? AND tenant_id = ?
       ORDER BY chunk_index ASC LIMIT ? OFFSET ?`,
    )
    .all(documentId, tenantId, limit, offset) as ChunkRow[]
  const total = (
    getDb()
      .prepare('SELECT COUNT(*) AS total FROM chunks WHERE document_id = ? AND tenant_id = ?')
      .get(documentId, tenantId) as { total: number }
  ).total
  return { items: rows.map(mapChunk), total }
}

/** ---------------------------------------------------------------- ingest jobs */

export function createJob(input: {
  id: string
  tenantId: string
  documentId: string
  type?: string
  message?: string
}): void {
  const now = new Date().toISOString()
  getDb()
    .prepare(
      `INSERT INTO jobs (id, tenant_id, document_id, type, status, progress, message, created_at, updated_at)
       VALUES (@id, @tenantId, @documentId, @type, 'queued', 0, @message, @now, @now)`,
    )
    .run({ type: 'ingest', message: null, ...input, now })
}

export function updateJob(
  jobId: string,
  patch: { status?: string; progress?: number; message?: string | null; error?: string | null },
): void {
  const sets: string[] = []
  const params: Record<string, unknown> = { id: jobId, now: new Date().toISOString() }
  for (const key of ['status', 'progress', 'message', 'error'] as const) {
    if (patch[key] === undefined) continue
    sets.push(`${key} = @${key}`)
    params[key] = patch[key]
  }
  if (sets.length === 0) return
  getDb().prepare(`UPDATE jobs SET ${sets.join(', ')}, updated_at = @now WHERE id = @id`).run(params)
}

export function listJobs(tenantId: string, documentId?: string): JobRow[] {
  const sql = documentId
    ? 'SELECT * FROM jobs WHERE tenant_id = ? AND document_id = ? ORDER BY created_at DESC LIMIT 20'
    : 'SELECT * FROM jobs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 50'
  const rows = documentId
    ? (getDb().prepare(sql).all(tenantId, documentId) as JobRow[])
    : (getDb().prepare(sql).all(tenantId) as JobRow[])
  return rows
}

/** Reset a failed document so the queue can pick it up again. */
export function markDocumentQueued(tenantId: string, id: string): void {
  getDb()
    .prepare(
      `UPDATE documents SET status = 'queued', progress = 0, error = NULL, updated_at = ? WHERE id = ? AND tenant_id = ?`,
    )
    .run(new Date().toISOString(), id, tenantId)
}
