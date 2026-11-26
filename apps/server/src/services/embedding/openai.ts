import { config } from '../../config.js'
import type { EmbeddingModel } from './types.js'

interface EmbeddingResponse {
  data?: Array<{ embedding?: number[]; index?: number }>
  error?: { message?: string }
}

/**
 * Any OpenAI-compatible `/embeddings` endpoint: OpenAI, Azure-style gateways,
 * DashScope, SiliconFlow, Ollama (`/v1/embeddings`), vLLM, Xinference...
 */
export function createRemoteEmbedding(): EmbeddingModel {
  const { baseUrl, apiKey, model, dimension, batchSize } = config.embedding

  const requestBatch = async (batch: string[], signal?: AbortSignal): Promise<number[][]> => {
    const response = await fetch(`${baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({ model, input: batch }),
      signal,
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new Error(`Embedding endpoint responded ${response.status}: ${detail.slice(0, 200)}`)
    }

    const body = (await response.json()) as EmbeddingResponse
    const vectors = (body.data ?? [])
      .slice()
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .map((item) => item.embedding ?? [])

    if (vectors.length !== batch.length || vectors.some((vector) => vector.length === 0)) {
      throw new Error('Embedding endpoint returned an unexpected number of vectors.')
    }
    return vectors
  }

  return {
    id: `remote:${model}`,
    dimension,
    async embed(texts, signal) {
      const output: number[][] = []
      for (let i = 0; i < texts.length; i += batchSize) {
        const batch = texts.slice(i, i + batchSize)
        const vectors = await requestBatch(batch, signal)
        output.push(...vectors)
      }
      return output
    },
  }
}
