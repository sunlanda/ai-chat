import { cosineSimilarity, type VectorHit, type VectorPoint, type VectorSearchParams, type VectorStore } from './types.js'

/** In-process store used by tests and by `VECTOR_DRIVER=memory` demos. */
export function createMemoryVectorStore(): VectorStore {
  const points = new Map<string, VectorPoint>()

  return {
    kind: 'memory',
    async ensure() {},
    async upsert(next) {
      for (const point of next) points.set(point.id, point)
    },
    async search({ tenantId, vector, topK, documentId }: VectorSearchParams): Promise<VectorHit[]> {
      return [...points.values()]
        .filter((point) => point.payload.tenantId === tenantId)
        .filter((point) => !documentId || point.payload.documentId === documentId)
        .map((point) => ({ id: point.id, score: cosineSimilarity(vector, point.vector), payload: point.payload }))
        .sort((a, b) => b.score - a.score)
        .slice(0, Math.max(1, topK))
    },
    async deleteDocument(tenantId, documentId) {
      for (const [id, point] of points) {
        if (point.payload.tenantId === tenantId && point.payload.documentId === documentId) points.delete(id)
      }
    },
    async count(tenantId) {
      return [...points.values()].filter((point) => point.payload.tenantId === tenantId).length
    },
    async health() {
      return true
    },
  }
}
