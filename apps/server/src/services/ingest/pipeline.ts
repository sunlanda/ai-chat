import { config } from '../../config.js'
import { AppError } from '../../errors.js'
import { getDocument, replaceChunks, updateDocument, updateJob } from '../../db/repo/documents.js'
import type { IngestResult, TextBlock } from '../../types.js'
import { newUuid, nowIso } from '../../utils/id.js'
import { logger } from '../../utils/logger.js'
import { getEmbeddingModel } from '../embedding/index.js'
import { getStorage } from '../storage/index.js'
import { getVectorStore } from '../vector/index.js'
import { buildChapters } from './chapters.js'
import { chunkChapters } from './chunker.js'
import { analyzeDocument } from './classify.js'
import { extractDocument } from './extract.js'

/** Safety valve: a runaway 2000-page PDF should not exhaust memory. */
const MAX_CHUNKS = 4_000
const UPSERT_BATCH = 64

export interface IngestOptions {
  jobId?: string
}

const textLength = (blocks: TextBlock[]): number =>
  blocks.reduce((total, block) => total + block.text.length, 0)

/**
 * Full knowledge-learning pipeline for one document:
 *
 *   storage → extract text → chapters → chunks → classify + summarise → embed → index
 *
 * Progress is written to both `documents` (for the list view) and `jobs`
 * (for the polling endpoint), so the console can show a live progress bar.
 */
export async function ingestDocument(
  documentId: string,
  tenantId: string,
  options: IngestOptions = {},
): Promise<IngestResult> {
  const document = getDocument(tenantId, documentId)
  if (!document) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.')

  const report = (status: Parameters<typeof updateDocument>[2]['status'], progress: number): void => {
    updateDocument(tenantId, documentId, { status, progress, error: null })
    if (options.jobId) updateJob(options.jobId, { status: 'running', progress })
  }

  try {
    report('extracting', 10)
    const buffer = await getStorage().get(document.storageKey)
    const extracted = await extractDocument(buffer, document.filename, document.mime)

    if (extracted.blocks.length === 0) {
      throw new AppError(
        422,
        'NO_TEXT_LAYER',
        'No extractable text found. Scanned PDFs need OCR before upload — export a text-based PDF or upload the Word original.',
      )
    }

    report('chunking', 30)
    const chapters = buildChapters(extracted.blocks, document.title)
    const drafts = chunkChapters(chapters, {
      size: config.ingest.chunkSize,
      overlap: config.ingest.chunkOverlap,
    })

    if (drafts.length === 0) {
      throw new AppError(422, 'NO_CHUNKS', 'The document produced no usable chunks.')
    }
    if (drafts.length > MAX_CHUNKS) {
      logger.warn(`Document ${documentId} produced ${drafts.length} chunks, truncating to ${MAX_CHUNKS}`)
      drafts.length = MAX_CHUNKS
    }

    const createdAt = nowIso()
    const chunks = drafts.map((draft, index) => ({
      id: newUuid(),
      tenantId,
      documentId,
      chapterIndex: draft.chapterIndex,
      chunkIndex: index,
      heading: draft.heading,
      content: draft.content,
      tokens: draft.tokens,
      createdAt,
    }))

    // Persist chunks first: the embedded vector driver joins against them.
    replaceChunks(tenantId, documentId, chunks)

    report('summarizing', 55)
    const analysis = await analyzeDocument({
      title: document.title,
      chapters,
      language: extracted.language,
    })

    report('embedding', 70)
    const embedding = getEmbeddingModel()
    const store = getVectorStore()
    await store.ensure(embedding.dimension)
    await store.deleteDocument(tenantId, documentId)

    const chapterTitles = new Map(analysis.chapters.map((chapter) => [chapter.index, chapter.title]))
    const vectors = await embedding.embed(chunks.map((chunk) => chunk.content))

    for (let offset = 0; offset < chunks.length; offset += UPSERT_BATCH) {
      const slice = chunks.slice(offset, offset + UPSERT_BATCH)
      await store.upsert(
        slice.map((chunk, index) => ({
          id: chunk.id,
          vector: vectors[offset + index] ?? [],
          payload: {
            tenantId,
            documentId,
            documentTitle: document.title,
            chunkId: chunk.id,
            chapterIndex: chunk.chapterIndex,
            chapterTitle: chapterTitles.get(chunk.chapterIndex) ?? chunk.heading,
            content: chunk.content,
          },
        })),
      )
      const ratio = Math.min(1, (offset + slice.length) / chunks.length)
      const progress = 70 + Math.round(ratio * 25)
      updateDocument(tenantId, documentId, { progress })
      if (options.jobId) updateJob(options.jobId, { progress })
    }

    const charCount = textLength(extracted.blocks)
    updateDocument(tenantId, documentId, {
      status: 'ready',
      progress: 100,
      error: null,
      category: analysis.category,
      tags: analysis.tags,
      language: extracted.language,
      pageCount: extracted.pageCount,
      charCount,
      chunkCount: chunks.length,
      summary: analysis.summary,
      chapters: analysis.chapters,
    })
    if (options.jobId) updateJob(options.jobId, { status: 'succeeded', progress: 100, message: 'ready' })

    logger.info(`Learned "${document.title}" — ${chapters.length} chapters, ${chunks.length} chunks`)

    return {
      documentId,
      chunkCount: chunks.length,
      category: analysis.category,
      chapters: analysis.chapters,
      summary: analysis.summary,
      language: extracted.language,
      pageCount: extracted.pageCount,
      charCount,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    updateDocument(tenantId, documentId, { status: 'failed', error: message })
    if (options.jobId) updateJob(options.jobId, { status: 'failed', error: message })
    logger.error(`Ingest failed for ${documentId}: ${message}`)
    throw error
  }
}
