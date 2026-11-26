export type InlineTokenType = 'text' | 'strong' | 'code'

export interface InlineToken {
  type: InlineTokenType
  value: string
}

export interface RichBlock {
  type: 'paragraph' | 'bullet' | 'quote'
  tokens: InlineToken[]
}

const INLINE_PATTERN = /(\*\*[^*]+\*\*|`[^`]+`)/g

/**
 * Minimal, safe inline formatter: supports **bold** and `code`.
 * Everything else is treated as plain text (never injected as HTML).
 */
export function parseInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = []
  let cursor = 0

  for (const match of text.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0
    if (index > cursor) tokens.push({ type: 'text', value: text.slice(cursor, index) })

    const raw = match[0]
    if (raw.startsWith('**')) tokens.push({ type: 'strong', value: raw.slice(2, -2) })
    else tokens.push({ type: 'code', value: raw.slice(1, -1) })

    cursor = index + raw.length
  }

  if (cursor < text.length) tokens.push({ type: 'text', value: text.slice(cursor) })
  return tokens
}

const BULLET = /^\s*(?:[-•*]|\d+[.)])\s+(.*)$/
const QUOTE = /^\s*>\s?(.*)$/

/**
 * Split a message into paragraphs, bullet lists and block quotes.
 *
 * Quotes matter because the offline (extractive) answer quotes source passages
 * with `> `; rendering them as a real blockquote keeps the raw markdown marker
 * out of the transcript.
 */
export function parseRichText(input: string): RichBlock[] {
  const blocks: RichBlock[] = []
  let paragraph: string[] = []
  let quote: string[] = []

  const flushParagraph = (): void => {
    if (paragraph.length === 0) return
    blocks.push({ type: 'paragraph', tokens: parseInline(paragraph.join('\n')) })
    paragraph = []
  }

  const flushQuote = (): void => {
    if (quote.length === 0) return
    blocks.push({ type: 'quote', tokens: parseInline(quote.join('\n')) })
    quote = []
  }

  for (const line of input.split('\n')) {
    if (line.trim().length === 0) {
      flushParagraph()
      flushQuote()
      continue
    }

    const quoted = QUOTE.exec(line)
    if (quoted) {
      flushParagraph()
      quote.push(quoted[1] ?? '')
      continue
    }

    const bullet = BULLET.exec(line)
    if (bullet) {
      flushParagraph()
      flushQuote()
      blocks.push({ type: 'bullet', tokens: parseInline(bullet[1] ?? '') })
      continue
    }

    flushQuote()
    paragraph.push(line)
  }

  flushParagraph()
  flushQuote()
  return blocks
}

export const plainText = (blocks: RichBlock[]): string =>
  blocks
    .map((block) => block.tokens.map((token) => token.value).join(''))
    .join('\n')
