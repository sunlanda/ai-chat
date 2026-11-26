export interface VectorPayload {
  tenantId: string
  documentId: string
  documentTitle: string
  chunkId: string
  chapterIndex: number
  chapterTitle: string | null
  content: string
}

export interface VectorPoint {
  id: string
  vector: number[]
  payload: VectorPayload
}

export interface VectorHit {
  id: string
  score: number
  payload: VectorPayload
}

export interface VectorSearchParams {
  tenantId: string
  vector: number[]
  topK: number
  /** Restrict the search to a single document (used by the playground filters). */
  documentId?: string
}

export interface VectorStore {
  readonly kind: 'qdrant' | 'embedded' | 'memory'
  /** Create the collection if needed and verify the dimension matches. */
  ensure(dimension: number): Promise<void>
  upsert(points: VectorPoint[]): Promise<void>
  search(params: VectorSearchParams): Promise<VectorHit[]>
  deleteDocument(tenantId: string, documentId: string): Promise<void>
  count(tenantId: string): Promise<number>
  health(): Promise<boolean>
}

/** Cosine similarity, tolerant of Float32Array input. */
export function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const length = Math.min(a.length, b.length)
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < length; i += 1) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    dot += x * y
    normA += x * x
    normB += y * y
  }
  if (normA === 0 || normB === 0) return 0
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

export const vectorToBlob = (vector: number[]): Buffer => Buffer.from(new Float32Array(vector).buffer)

export const blobToVector = (blob: Buffer): Float32Array =>
  new Float32Array(blob.buffer, blob.byteOffset, Math.floor(blob.byteLength / 4))
