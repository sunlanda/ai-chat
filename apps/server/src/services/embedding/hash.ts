import type { EmbeddingModel } from './types.js'

const FNV_OFFSET = 0x811c9dc5
const FNV_PRIME = 0x01000193

const fnv1a = (input: string): number => {
  let hash = FNV_OFFSET
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, FNV_PRIME) >>> 0
  }
  return hash >>> 0
}

const CJK = /[\u3400-\u9fff\uf900-\ufaff]/

/**
 * Token-stream for the offline embedding: latin words as one token, CJK as
 * unigrams + bigrams (bigrams carry most of the meaning for Chinese).
 */
export function embedTokens(text: string): string[] {
  const normalized = text.toLowerCase()
  const tokens: string[] = []
  const latin = normalized.match(/[a-z0-9]+(?:['-][a-z0-9]+)*/g) ?? []
  tokens.push(...latin)

  const cjkChars = Array.from(normalized).filter((char) => CJK.test(char))
  for (let i = 0; i < cjkChars.length; i += 1) {
    tokens.push(cjkChars[i]!)
    const next = cjkChars[i + 1]
    if (next) tokens.push(`${cjkChars[i]}${next}`)
  }
  return tokens
}

/**
 * Deterministic hashed bag-of-words embedding.
 *
 * This is the zero-dependency fallback used when no embedding API is
 * configured: it keeps the whole pipeline (chunking, indexing, retrieval,
 * citations) working offline with lexical rather than semantic matching.
 * Quality is well below a real embedding model — always configure one for
 * production, but this makes `docker compose up` useful on day one.
 */
export function createHashEmbedding(dimension = 512): EmbeddingModel {
  return {
    id: `hash:${dimension}`,
    dimension,
    async embed(texts) {
      return texts.map((text) => {
        const vector = new Float32Array(dimension)
        for (const token of embedTokens(text)) {
          if (token.length < 1) continue
          const hash = fnv1a(token)
          const index = hash % dimension
          const sign = (hash >>> 31) === 1 ? -1 : 1
          vector[index] += sign
        }
        let norm = 0
        for (let i = 0; i < dimension; i += 1) norm += vector[i]! * vector[i]!
        norm = Math.sqrt(norm)
        if (norm > 0) {
          for (let i = 0; i < dimension; i += 1) vector[i] = vector[i]! / norm
        }
        return Array.from(vector)
      })
    },
  }
}
