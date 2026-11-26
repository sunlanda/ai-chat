import { config, hasEmbeddingApi } from '../../config.js'
import { logger } from '../../utils/logger.js'
import { createHashEmbedding } from './hash.js'
import { createRemoteEmbedding } from './openai.js'
import type { EmbeddingModel } from './types.js'

let model: EmbeddingModel | null = null

export function getEmbeddingModel(): EmbeddingModel {
  if (model) return model
  if (hasEmbeddingApi()) {
    model = createRemoteEmbedding()
    logger.info(`Embeddings: ${model.id} (dim ${model.dimension})`)
  } else {
    model = createHashEmbedding(512)
    logger.warn(
      'No embedding API key configured — using the offline hashed embedding. ' +
        'Retrieval quality will be lexical only; set EMBEDDING_API_KEY (or OPENAI_API_KEY) for semantic search.',
    )
  }
  return model
}

/** Test hook. */
export function setEmbeddingModel(next: EmbeddingModel | null): void {
  model = next
}

export const embeddingDimension = (): number => getEmbeddingModel().dimension

export type { EmbeddingModel }
export { config as embeddingConfig }
