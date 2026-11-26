export interface EmbeddingModel {
  readonly id: string
  readonly dimension: number
  /** Returns one vector per input string, in the same order. */
  embed(texts: string[], signal?: AbortSignal): Promise<number[][]>
}
