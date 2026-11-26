import { describe, expect, it } from 'vitest'

import type { TextBlock } from '../../types.js'
import { buildChapters, extractiveSummary, pickBoundaryLevel } from './chapters.js'

const md = (...lines: string[]): TextBlock[] =>
  lines.map((line) => {
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    return heading
      ? { type: 'heading' as const, text: heading[2]!, level: heading[1]!.length }
      : { type: 'paragraph' as const, text: line }
  })

describe('pickBoundaryLevel', () => {
  it('ignores a single h1 title and splits on the repeated h2 level', () => {
    expect(pickBoundaryLevel([1, 2, 2, 2, 3])).toBe(2)
  })

  it('prefers the shallowest repeated level', () => {
    expect(pickBoundaryLevel([2, 2, 3, 3, 3])).toBe(2)
  })

  it('falls back to the shallowest level when nothing repeats', () => {
    expect(pickBoundaryLevel([1, 3])).toBe(1)
  })

  it('falls back to level 4 for documents without headings', () => {
    expect(pickBoundaryLevel([])).toBe(4)
  })
})

describe('buildChapters', () => {
  const long = (seed: string): string => `${seed}${'。'.padEnd(180, '详')}`

  it('groups blocks under their heading and keeps the leading title', () => {
    const chapters = buildChapters(
      md('# 产品手册', long('Aurora 系列总览'), '## 技术规格', long('续航 38 小时'), '## 价格', long('售价 899 元')),
      '产品手册',
    )

    expect(chapters).toHaveLength(3)
    expect(chapters[0]).toMatchObject({ index: 0, title: '产品手册', level: 1 })
    expect(chapters[1]).toMatchObject({ index: 1, title: '技术规格', level: 2 })
    expect(chapters[1]!.blocks).toHaveLength(1)
    expect(chapters[2]).toMatchObject({ index: 2, title: '价格', level: 2 })
  })

  it('merges a thin cover page into the first real chapter', () => {
    const chapters = buildChapters(md('# 封面', '内部资料', '## 甲', long('甲正文'), '## 乙', long('乙正文')), 'doc')

    expect(chapters).toHaveLength(2)
    expect(chapters[0]!.title).toBe('甲')
    // The cover fragment is prepended instead of becoming an empty chapter.
    expect(chapters[0]!.blocks.map((block) => block.text)).toContain('内部资料')
    expect(chapters.map((chapter) => chapter.index)).toEqual([0, 1])
  })

  it('counts characters per chapter', () => {
    const chapters = buildChapters(md('## 甲', long('一二三'), '## 乙', long('四五')), 'doc')

    expect(chapters).toHaveLength(2)
    expect(chapters[0]!.charCount).toBeGreaterThan(180)
    expect(chapters[0]!.charCount).toBeGreaterThan(chapters[1]!.charCount)
  })

  it('drops chapters that contain no body text', () => {
    const chapters = buildChapters(md('## 空章节', '## 有内容', '正文'), 'doc')

    expect(chapters).toHaveLength(1)
    expect(chapters[0]!.title).toBe('有内容')
  })

  it('uses the fallback title when the document has no headings at all', () => {
    const chapters = buildChapters(md('只有一段正文。'), '未命名文档')

    expect(chapters).toHaveLength(1)
    expect(chapters[0]).toMatchObject({ title: '未命名文档', level: 0 })
  })
})

describe('extractiveSummary', () => {
  it('returns the first sentences up to the character budget', () => {
    const summary = extractiveSummary('第一句介绍产品。第二句说明续航。第三句讲价格。', 10)

    expect(summary.length).toBeLessThanOrEqual(13)
    expect(summary.startsWith('第一句')).toBe(true)
  })

  it('collapses whitespace and trims trailing punctuation noise', () => {
    expect(extractiveSummary('  多行\n\n文本   内容  ', 100)).toBe('多行 文本 内容')
  })

  it('returns an empty string for blank input', () => {
    expect(extractiveSummary('   \n  ', 50)).toBe('')
  })
})
