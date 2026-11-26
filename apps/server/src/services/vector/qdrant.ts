import { config } from '../../config.js'
import { AppError } from '../../errors.js'
import { logger } from '../../utils/logger.js'
import type { VectorHit, VectorPayload, VectorPoint, VectorSearchParams, VectorStore } from './types.js'

interface QdrantPoint {
  id: string | number
  score?: number
  payload?: Record<string, unknown>
}

const asPayload = (raw: Record<string, unknown> | undefined, fallbackId: string): VectorPayload => ({
  tenantId: String(raw?.tenantId ?? ''),
  documentId: String(raw?.documentId ?? ''),
  documentTitle: String(raw?.documentTitle ?? ''),
  chunkId: String(raw?.chunkId ?? fallbackId),
  chapterIndex: Number(raw?.chapterIndex ?? 0),
  chapterTitle: typeof raw?.chapterTitle === 'string' ? raw.chapterTitle : null,
  content: String(raw?.content ?? ''),
})

/**
 * Qdrant over its REST API — no SDK dependency, works against Qdrant Cloud and
 * any self-hosted version. Tenant isolation is enforced with a payload filter,
 * so a bug in one query can never return another customer's chunks.
 */
export function createQdrantVectorStore(): VectorStore {
  const { url, apiKey, collection } = config.vector
  const base = `${url}/collections/${encodeURIComponent(collection)}`

  const call = async (path: string, init: RequestInit = {}): Promise<{ status: number; body: unknown }> => {
    const response = await fetch(`${url}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { 'api-key': apiKey } : {}),
        ...(init.headers ?? {}),
      },
    })
    const text = await response.text()
    let body: unknown = null
    if (text) {
      try {
        body = JSON.parse(text)
      } catch {
        body = { raw: text.slice(0, 200) }
      }
    }
    return { status: response.status, body }
  }

  const tenantFilter = (tenantId: string, documentId?: string) => ({
    must: [
      { key: 'tenantId', match: { value: tenantId } },
      ...(documentId ? [{ key: 'documentId', match: { value: documentId } }] : []),
    ],
  })

  return {
    kind: 'qdrant',

    async ensure(dimension: number) {
      const existing = await call(base, { method: 'GET' })

      if (existing.status === 200) {
        const vectors = (existing.body as { result?: { config?: { params?: { vectors?: unknown } } } })?.result
          ?.config?.params?.vectors
        const size =
          typeof vectors === 'object' && vectors !== null && 'size' in vectors
            ? Number((vectors as { size?: number }).size)
            : undefined
        if (size && size !== dimension) {
          throw new AppError(
            500,
            'VECTOR_DIM_MISMATCH',
            `Qdrant collection "${collection}" uses ${size}-dim vectors but the configured embedding model produces ${dimension}. ` +
              'Set QDRANT_COLLECTION to a new name (or delete the collection) after changing embedding models.',
          )
        }
        return
      }

      if (existing.status !== 404) {
        throw new AppError(502, 'VECTOR_STORE_UNAVAILABLE', `Qdrant responded ${existing.status}.`)
      }

      const created = await call(base, {
        method: 'PUT',
        body: JSON.stringify({ vectors: { size: dimension, distance: 'Cosine' } }),
      })
      if (created.status >= 300) {
        throw new AppError(502, 'VECTOR_STORE_UNAVAILABLE', `Cannot create collection: ${created.status}`)
      }
      logger.info(`Created Qdrant collection "${collection}" (${dimension} dims)`)
    },

    async upsert(points: VectorPoint[]) {
      if (points.length === 0) return
      const { status, body } = await call(`${base}/points?wait=true`, {
        method: 'PUT',
        body: JSON.stringify({
          points: points.map((point) => ({
            id: point.id,
            vector: point.vector,
            payload: point.payload,
          })),
        }),
      })
      if (status >= 300) {
        throw new AppError(502, 'VECTOR_UPSERT_FAILED', `Qdrant upsert failed (${status}): ${JSON.stringify(body).slice(0, 200)}`)
      }
    },

    async search({ tenantId, vector, topK, documentId }: VectorSearchParams): Promise<VectorHit[]> {
      const filter = tenantFilter(tenantId, documentId)

      // Query API (Qdrant >= 1.10); fall back to the legacy search endpoint.
      const query = await call(`${base}/points/query`, {
        method: 'POST',
        body: JSON.stringify({ query: vector, limit: topK, with_payload: true, filter }),
      })

      let points: QdrantPoint[] = []
      if (query.status === 200) {
        points = ((query.body as { result?: { points?: QdrantPoint[] } })?.result?.points ?? []) as QdrantPoint[]
      } else {
        const legacy = await call(`${base}/points/search`, {
          method: 'POST',
          body: JSON.stringify({ vector, limit: topK, with_payload: true, filter }),
        })
        if (legacy.status >= 300) {
          throw new AppError(502, 'VECTOR_SEARCH_FAILED', `Qdrant search failed (${legacy.status}).`)
        }
        points = ((legacy.body as { result?: QdrantPoint[] })?.result ?? []) as QdrantPoint[]
      }

      return points.map((point) => {
        const id = String(point.id)
        return { id, score: Number(point.score ?? 0), payload: asPayload(point.payload, id) }
      })
    },

    async deleteDocument(tenantId, documentId) {
      const { status } = await call(`${base}/points/delete?wait=true`, {
        method: 'POST',
        body: JSON.stringify({ filter: tenantFilter(tenantId, documentId) }),
      })
      if (status >= 300) {
        logger.warn(`Qdrant delete failed with status ${status}`)
      }
    },

    async count(tenantId) {
      const { status, body } = await call(`${base}/points/count`, {
        method: 'POST',
        body: JSON.stringify({ filter: tenantFilter(tenantId), exact: true }),
      })
      if (status >= 300) return 0
      return Number((body as { result?: { count?: number } })?.result?.count ?? 0)
    },

    async health() {
      try {
        const response = await fetch(`${url}/collections`, {
          headers: apiKey ? { 'api-key': apiKey } : {},
        })
        return response.ok
      } catch {
        return false
      }
    },
  }
}
