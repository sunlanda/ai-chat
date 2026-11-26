import { describe, expect, it } from 'vitest'

import type { TextBlock } from '../../types.js'
import type { Chapter } from './chapters.js'
import { chunkChapter, estimateTokens, overlapTail, splitLongText } from './chunker.js'

const chapter = (title: string, blocks: TextBlock[], index = 0): Chapter => ({
  index,
  title,
  level: 2,
  blocks,
  charCount: blocks.reduce((total, block) => total + block.text.length, 0),
})

describe('estimateTokens', () => {
  it('counts CJK glyphs one-by-one and Latin text at four chars per token', () => {
    expect(estimateTokens('你好世界')).toBe(4)
    expect(estimateTokens('abcdefgh')).toBe(2)
    expect(estimateTokens('你好abcdefgh')).toBe(4)
  })
})

describe('splitLongText', () => {
  it('keeps short text untouched', () => {
    expect(splitLongText('短文本', 100)).toEqual(['短文本'])
  })

  it('cuts at sentence boundaries instead of mid-sentence', () => {
    const text = `${'甲'.repeat(60)}。${'乙'.repeat(60)}。`
    const parts = splitLongText(text, 80)

    expect(parts.length).toBeGreaterThan(1)
    expect(parts[0]!.endsWith('。')).toBe(true)
    expect(parts.join('')).toBe(text)
  })

  it('always makes progress even without punctuation', () => {
    const parts = splitLongText('x'.repeat(250), 100)

    expect(parts.join('')).toBe('x'.repeat(250))
    expect(parts.every((part) => part.length <= 100)).toBe(true)
  })
})

describe('overlapTail', () => {
  it('returns nothing when overlap is disabled', () => {
    expect(overlapTail('一段文字。', 0)).toBe('')
  })

  it('snaps the tail to a sentence boundary', () => {
    const tail = overlapTail('第一句。第二句。第三句。', 6)

    expect(tail).toBe('第三句。')
  })

  it('returns an empty string when the text is shorter than the overlap', () => {
    expect(overlapTail('短。', 10)).toBe('')
  })
})

describe('chunkChapter', () => {
  it('prefixes the chunk with the chapter title and keeps headings inline', () => {
    const chunks = chunkChapter(chapter('技术规格', [{ type: 'paragraph', text: '续航 38 小时。' }]), {
      size: 800,
      overlap: 0,
    })

    expect(chunks).toHaveLength(1)
    expect(chunks[0]!.content).toContain('【技术规格】')
    expect(chunks[0]!.content).toContain('续航 38 小时。')
    expect(chunks[0]!.chapterIndex).toBe(0)
    expect(chunks[0]!.heading).toBe('技术规格')
  })

  it('splits long chapters into multiple chunks that respect the size budget', () => {
    const blocks: TextBlock[] = Array.from({ length: 6 }, (_, index) => ({
      type: 'paragraph' as const,
      text: `${'内容'.repeat(40)}第${index}段。`,
    }))
    const chunks = chunkChapter(chapter('长章节', blocks), { size: 200, overlap: 20 })

    expect(chunks.length).toBeGreaterThan(1)
    expect(chunks.every((chunk) => chunk.content.length <= 260)).toBe(true)
    expect(chunks.map((chunk) => chunk.chapterIndex)).toEqual(chunks.map(() => 0))
  })

  it('never produces empty chunks', () => {
    const chunks = chunkChapter(chapter('空章节', []), { size: 400, overlap: 0 })

    expect(chunks).toHaveLength(1)
    expect(chunks[0]!.content).toBe('【空章节】')
  })

  it('carries a sentence-safe overlap between consecutive chunks', () => {
    const text = Array.from({ length: 8 }, (_, index) => `第${index}句讲的是产品参数。`).join('')
    const chunks = chunkChapter(chapter('规格', [{ type: 'paragraph', text }]), { size: 60, overlap: 20 })

    expect(chunks.length).toBeGreaterThan(1)
    const firstTail = chunks[0]!.content.slice(-20)
    const sharedChar = Array.from(firstTail).find((char) => chunks[1]!.content.includes(char))
    expect(sharedChar).toBeDefined()
  })
})
