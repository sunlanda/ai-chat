import type { Chapter } from './chapters.js'

export interface DraftChunk {
  chapterIndex: number
  heading: string | null
  content: string
  tokens: number
}

export interface ChunkOptions {
  /** Target characters per chunk. */
  size: number
  /** Characters repeated from the previous chunk to preserve context. */
  overlap: number
}

/** Rough token estimate: CJK glyphs ≈ 1 token, latin ≈ 4 chars per token. */
export const estimateTokens = (text: string): number => {
  const cjk = (text.match(/[\u3400-\u9fff]/g) ?? []).length
  const latin = text.length - cjk
  return cjk + Math.ceil(latin / 4)
}

const SENTENCE_END = /[。！？!?；;\n]/

/** Hard-split an over-long paragraph at sentence boundaries, then by length. */
export function splitLongText(text: string, size: number): string[] {
  if (text.length <= size) return [text]

  const parts: string[] = []
  let rest = text
  while (rest.length > size) {
    const window = rest.slice(0, size)
    let cut = -1
    for (let i = window.length - 1; i > size * 0.5; i -= 1) {
      if (SENTENCE_END.test(window[i] ?? '')) {
        cut = i + 1
        break
      }
    }
    if (cut === -1) cut = size
    parts.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
  }
  if (rest) parts.push(rest)
  return parts.filter((part) => part.length > 0)
}

/** Tail of the previous chunk, snapped to a sentence boundary. */
export function overlapTail(text: string, overlap: number): string {
  if (overlap <= 0 || text.length <= overlap) return ''
  const tail = text.slice(-overlap)
  const boundary = tail.search(SENTENCE_END)
  if (boundary === -1) return tail
  return tail.slice(boundary + 1).trim()
}

export function chunkChapter(chapter: Chapter, options: ChunkOptions): DraftChunk[] {
  const { size, overlap } = options
  const segments: string[] = []
  // Leading the chunk with its chapter title improves both the embedding and
  // the snippet quality when the passage is quoted back to the visitor.
  if (chapter.title) segments.push(`【${chapter.title}】`)

  for (const block of chapter.blocks) {
    const text = block.text.trim()
    if (!text) continue
    if (block.type === 'heading') {
      segments.push(`【${text}】`)
      continue
    }
    if (text.length <= size) {
      segments.push(text)
      continue
    }
    segments.push(...splitLongText(text, size))
  }

  const chunks: DraftChunk[] = []
  let buffer = ''

  const flush = (): void => {
    const content = buffer.trim()
    if (content.length > 0) {
      chunks.push({
        chapterIndex: chapter.index,
        heading: chapter.title,
        content,
        tokens: estimateTokens(content),
      })
    }
  }

  for (const segment of segments) {
    if (buffer.length > 0 && buffer.length + segment.length + 1 > size) {
      flush()
      const tail = overlapTail(buffer, overlap)
      buffer = tail ? `${tail}\n${segment}` : segment
    } else {
      buffer = buffer ? `${buffer}\n${segment}` : segment
    }
  }
  flush()

  return chunks
}

export function chunkChapters(chapters: Chapter[], options: ChunkOptions): DraftChunk[] {
  return chapters.flatMap((chapter) => chunkChapter(chapter, options))
}
