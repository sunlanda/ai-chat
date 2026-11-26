import mammoth from 'mammoth'
import { AppError } from '../../errors.js'
import type { Locale, TextBlock } from '../../types.js'

export type DocumentKind = 'pdf' | 'docx' | 'markdown' | 'text'

export const SUPPORTED_UPLOAD_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'text/markdown',
  'text/plain',
]

const EXTENSION_KIND: Record<string, DocumentKind> = {
  pdf: 'pdf',
  docx: 'docx',
  md: 'markdown',
  markdown: 'markdown',
  txt: 'text',
  text: 'text',
}

export function detectKind(filename: string, mimeType: string): DocumentKind {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  const byExt = EXTENSION_KIND[ext]
  if (byExt) return byExt
  if (mimeType.includes('pdf')) return 'pdf'
  if (mimeType.includes('wordprocessingml') || mimeType.includes('msword')) return 'docx'
  if (mimeType.startsWith('text/markdown')) return 'markdown'
  if (mimeType.startsWith('text/')) return 'text'
  throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', `Unsupported file type: ${filename || mimeType}`)
}

const normalizeLine = (line: string): string =>
  line
    .replace(/\u00a0/g, ' ')
    .replace(/[\t\u200b\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** "12" / "- 12 -" / "第 3 页" are page furniture, not knowledge. */
const isPageFurniture = (line: string): boolean =>
  /^[-–—\s]*\d{1,4}[-–—\s]*$/.test(line) ||
  /^第?\s*\d{1,4}\s*[页\/]\s*(共\s*\d+\s*页)?$/.test(line) ||
  /^page\s+\d+(\s+of\s+\d+)?$/i.test(line)

export interface ExtractResult {
  blocks: TextBlock[]
  pageCount: number
  language: Locale
}

/** Chinese text is detected by the CJK ratio; everything else is treated as English. */
export function detectLanguage(text: string): Locale {
  const cjk = (text.match(/[\u3400-\u9fff]/g) ?? []).length
  const latin = (text.match(/[A-Za-z]/g) ?? []).length
  if (cjk === 0 && latin === 0) return 'zh-CN'
  return cjk / (cjk + latin) > 0.15 ? 'zh-CN' : 'en-US'
}

/** ---------------------------------------------------------------- plain text */

export function blocksFromMarkdown(raw: string): TextBlock[] {
  const blocks: TextBlock[] = []
  const lines = raw.split(/\r?\n/)
  let paragraph: string[] = []
  let inCodeFence = false

  const flush = (): void => {
    const text = normalizeLine(paragraph.join(' '))
    if (text) blocks.push({ type: 'paragraph', text })
    paragraph = []
  }

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      flush()
      inCodeFence = !inCodeFence
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (!inCodeFence && heading) {
      flush()
      const text = normalizeLine(heading[2] ?? '')
      if (text) blocks.push({ type: 'heading', text, level: heading[1]!.length })
      continue
    }
    if (!line.trim()) {
      flush()
      continue
    }
    if (isPageFurniture(normalizeLine(line))) continue
    paragraph.push(line)
  }
  flush()
  return blocks
}

export function blocksFromPlainText(raw: string): TextBlock[] {
  return raw
    .split(/\r?\n\s*\r?\n/)
    .map(normalizeLine)
    .filter((text) => text.length > 0 && !isPageFurniture(text))
    .map((text) => ({ type: 'paragraph', text }) as TextBlock)
}

/** -------------------------------------------------------------------- docx */

const HTML_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
  '&ldquo;': '“',
  '&rdquo;': '”',
  '&mdash;': '—',
  '&ndash;': '–',
}

const decodeEntities = (text: string): string =>
  text
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&[a-z#0-9]+;/gi, (entity) => HTML_ENTITIES[entity.toLowerCase()] ?? entity)

/** Converts mammoth's HTML into heading/paragraph blocks (no DOM needed). */
export function blocksFromHtml(html: string): TextBlock[] {
  const blocks: TextBlock[] = []
  const pattern = /<(h[1-6]|p|li|td)[^>]*>([\s\S]*?)<\/\1>/gi
  let match: RegExpExecArray | null

  while ((match = pattern.exec(html)) !== null) {
    const tag = (match[1] ?? 'p').toLowerCase()
    const text = normalizeLine(decodeEntities((match[2] ?? '').replace(/<[^>]+>/g, ' ')))
    if (!text || text.length < 2) continue

    if (tag.startsWith('h') && tag.length === 2) {
      blocks.push({ type: 'heading', text, level: Number(tag[1]) })
    } else {
      if (isPageFurniture(text)) continue
      blocks.push({ type: 'paragraph', text })
    }
  }
  return blocks
}

/** --------------------------------------------------------------------- pdf */

interface PdfTextItem {
  str?: string
  transform?: number[]
  height?: number
  width?: number
}

interface PdfLine {
  y: number
  size: number
  parts: Array<{ x: number; str: string }>
}

const median = (values: number[]): number => {
  if (values.length === 0) return 12
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 12
}

/**
 * pdfjs emits absolutely positioned text runs. We rebuild lines by their
 * baseline Y, then infer headings from the font size relative to the document
 * median — a cheap but surprisingly reliable heuristic for manuals.
 */
export function blocksFromPdfItems(items: PdfTextItem[]): TextBlock[] {
  const lines: PdfLine[] = []
  const buckets = new Map<number, PdfLine>()

  for (const item of items) {
    const str = item.str ?? ''
    if (!str.trim()) continue
    const transform = item.transform ?? [1, 0, 0, 12, 0, 0]
    const y = transform[5] ?? 0
    const size = Math.abs(transform[3] ?? 0) || item.height || 12
    const x = transform[4] ?? 0
    const bucket = Math.round(y / 3)

    const existing = buckets.get(bucket)
    if (existing) {
      existing.parts.push({ x, str })
      existing.size = Math.max(existing.size, size)
    } else {
      const line: PdfLine = { y, size, parts: [{ x, str }] }
      buckets.set(bucket, line)
      lines.push(line)
    }
  }

  lines.sort((a, b) => b.y - a.y)

  const sizes: number[] = []
  for (const line of lines) {
    const text = line.parts.map((part) => part.str).join('').trim()
    if (text) sizes.push(line.size)
  }
  const baseSize = median(sizes)

  const blocks: TextBlock[] = []
  let paragraph: string[] = []
  let previousY: number | null = null
  let previousSize = baseSize

  const flushParagraph = (): void => {
    const text = normalizeLine(paragraph.join(' '))
    if (text) blocks.push({ type: 'paragraph', text })
    paragraph = []
  }

  for (const line of lines) {
    const text = normalizeLine(
      line.parts
        .sort((a, b) => a.x - b.x)
        .map((part) => part.str)
        .join(' '),
    )
    if (!text || isPageFurniture(text)) continue

    const ratio = line.size / baseSize
    const looksLikeHeading = ratio >= 1.18 && text.length <= 90

    if (looksLikeHeading) {
      flushParagraph()
      blocks.push({
        type: 'heading',
        text,
        level: ratio >= 1.6 ? 1 : ratio >= 1.35 ? 2 : 3,
      })
    } else {
      const gap = previousY === null ? 0 : previousY - line.y
      if (gap > previousSize * 1.9 && paragraph.length > 0) flushParagraph()
      paragraph.push(text)
    }

    previousY = line.y
    previousSize = line.size
  }
  flushParagraph()

  return blocks
}

interface PdfDocumentLike {
  numPages: number
  getPage(page: number): Promise<{ getTextContent(): Promise<{ items: PdfTextItem[] }> }>
  destroy(): Promise<void>
}

interface PdfModule {
  getDocument(options: Record<string, unknown>): { promise: Promise<PdfDocumentLike> }
}

const loadPdfJs = async (): Promise<PdfModule> => {
  const module = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as PdfModule
  return module
}

export async function extractPdfBlocks(buffer: Buffer): Promise<ExtractResult> {
  const pdfjs = await loadPdfJs()
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    isEvalSupported: false,
    useSystemFonts: true,
    disableFontFace: true,
    useWorkerFetch: false,
  }).promise

  const blocks: TextBlock[] = []
  try {
    for (let page = 1; page <= doc.numPages; page += 1) {
      const pageProxy = await doc.getPage(page)
      const content = await pageProxy.getTextContent()
      for (const block of blocksFromPdfItems(content.items)) {
        blocks.push({ ...block, page })
      }
    }
  } finally {
    await doc.destroy().catch(() => undefined)
  }

  return { blocks, pageCount: doc.numPages, language: detectLanguage(blocks.map((b) => b.text).join(' ')) }
}

/** ------------------------------------------------------------------ public */

export async function extractDocument(
  buffer: Buffer,
  filename: string,
  mimeType: string,
): Promise<ExtractResult> {
  const kind = detectKind(filename, mimeType)

  if (kind === 'pdf') return extractPdfBlocks(buffer)

  if (kind === 'docx') {
    const result = await mammoth.convertToHtml({ buffer })
    const blocks = blocksFromHtml(result.value)
    return { blocks, pageCount: 0, language: detectLanguage(blocks.map((b) => b.text).join(' ')) }
  }

  const text = buffer.toString('utf8').replace(/^\ufeff/, '')
  const blocks = kind === 'markdown' ? blocksFromMarkdown(text) : blocksFromPlainText(text)
  return { blocks, pageCount: 0, language: detectLanguage(text) }
}
