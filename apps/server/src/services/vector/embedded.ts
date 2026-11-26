import { getDb, transaction } from '../../db/index.js'
import {
  blobToVector,
  cosineSimilarity,
  vectorToBlob,
  type VectorHit,
  type VectorPoint,
  type VectorSearchParams,
  type VectorStore,
} from './types.js'

interface SearchRow {
  chunk_id: string
  document_id: string
  tenant_id: string
  vector: Buffer
  content: string
  heading: string | null
  chapter_index: number
  title: string
}

/**
 * Brute-force vector index stored in SQLite.
 *
 * Zero extra infrastructure — the whole knowledge base lives in the same file
 * as the metadata, which makes "one command, fully private" possible. Cosine
 * is computed in JS, so this is comfortable up to roughly 50k chunks; beyond
 * that switch `VECTOR_DRIVER=qdrant`.
 */
export function createEmbeddedVectorStore(): VectorStore {
  return {
    kind: 'embedded',

    async ensure() {
      // Dimension is stored per row: no collection to create.
    },

    async upsert(points: VectorPoint[]) {
      const db = getDb()
      const statement = db.prepare(
        `INSERT INTO chunk_vectors (chunk_id, tenant_id, document_id, dim, vector)
         VALUES (@chunkId, @tenantId, @documentId, @dim, @vector)
         ON CONFLICT(chunk_id) DO UPDATE SET
           vector = excluded.vector, dim = excluded.dim, tenant_id = excluded.tenant_id`,
      )
      transaction(() => {
        for (const point of points) {
          statement.run({
            chunkId: point.id,
            tenantId: point.payload.tenantId,
            documentId: point.payload.documentId,
            dim: point.vector.length,
            vector: vectorToBlob(point.vector),
          })
        }
      })
    },

    async search({ tenantId, vector, topK, documentId }: VectorSearchParams): Promise<VectorHit[]> {
      const rows = getDb()
        .prepare(
          `SELECT v.chunk_id, v.document_id, v.tenant_id, v.vector,
                  c.content, c.heading, c.chapter_index, d.title
             FROM chunk_vectors v
             JOIN chunks c ON c.id = v.chunk_id
             JOIN documents d ON d.id = v.document_id
            WHERE v.tenant_id = @tenantId
              AND (@documentId IS NULL OR v.document_id = @documentId)`,
        )
        .all({ tenantId, documentId: documentId ?? null }) as SearchRow[]

      const scored = rows
        .map((row) => ({
          id: row.chunk_id,
          score: cosineSimilarity(vector, blobToVector(row.vector)),
          payload: {
            tenantId: row.tenant_id,
            documentId: row.document_id,
            documentTitle: row.title,
            chunkId: row.chunk_id,
            chapterIndex: row.chapter_index,
            chapterTitle: row.heading,
            content: row.content,
          },
        }))
        .sort((a, b) => b.score - a.score)

      return scored.slice(0, Math.max(1, topK))
    },

    async deleteDocument(tenantId, documentId) {
      getDb()
        .prepare('DELETE FROM chunk_vectors WHERE tenant_id = ? AND document_id = ?')
        .run(tenantId, documentId)
    },

    async count(tenantId) {
      const row = getDb()
        .prepare('SELECT COUNT(*) AS total FROM chunk_vectors WHERE tenant_id = ?')
        .get(tenantId) as { total: number }
      return row.total
    },

    async health() {
      return true
    },
  }
}
