import { config } from '../../config.js'
import type { RetrievedChunk } from '../../types.js'
import { getEmbeddingModel } from '../embedding/index.js'
import { getVectorStore } from '../vector/index.js'

export interface RetrieveOptions {
  tenantId: string
  query: string
  topK?: number
  minScore?: number
  documentId?: string
  signal?: AbortSignal
}

/**
 * Semantic retrieval scoped to one tenant. The tenant filter is applied inside
 * the vector store itself (Qdrant payload filter / SQL WHERE), never post-hoc,
 * so a misconfigured caller cannot widen the scope.
 */
export async function retrieve(options: RetrieveOptions): Promise<RetrievedChunk[]> {
  const query = options.query.trim()
  if (!query) return []

  const topK = options.topK ?? config.rag.topK
  const minScore = options.minScore ?? config.rag.minScore

  const embedding = getEmbeddingModel()
  const [vector] = await embedding.embed([query], options.signal)
  if (!vector) return []

  const hits = await getVectorStore().search({
    tenantId: options.tenantId,
    vector,
    topK,
    documentId: options.documentId,
  })

  const seen = new Set<string>()
  const chunks: RetrievedChunk[] = []
  let contextChars = 0

  for (const hit of hits) {
    if (hit.score < minScore) continue
    if (seen.has(hit.payload.chunkId)) continue
    if (contextChars + hit.payload.content.length > config.rag.maxContextChars && chunks.length > 0) break

    seen.add(hit.payload.chunkId)
    contextChars += hit.payload.content.length
    chunks.push({
      chunkId: hit.payload.chunkId,
      documentId: hit.payload.documentId,
      documentTitle: hit.payload.documentTitle,
      chapterTitle: hit.payload.chapterTitle,
      chapterIndex: hit.payload.chapterIndex,
      content: hit.payload.content,
      score: hit.score,
    })
  }

  return chunks
}
