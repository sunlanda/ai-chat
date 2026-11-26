import { config } from '../../config.js'
import { logger } from '../../utils/logger.js'
import { createEmbeddedVectorStore } from './embedded.js'
import { createMemoryVectorStore } from './memory.js'
import { createQdrantVectorStore } from './qdrant.js'
import type { VectorStore } from './types.js'

let store: VectorStore | null = null

export function getVectorStore(): VectorStore {
  if (store) return store
  switch (config.vector.driver) {
    case 'qdrant':
      store = createQdrantVectorStore()
      break
    case 'memory':
      store = createMemoryVectorStore()
      break
    default:
      store = createEmbeddedVectorStore()
      logger.info('Vector index: embedded SQLite (set QDRANT_URL for Qdrant)')
  }
  return store
}

/** Test hook. */
export function setVectorStore(next: VectorStore | null): void {
  store = next
}

export type { VectorStore, VectorHit, VectorPayload, VectorPoint } from './types.js'
