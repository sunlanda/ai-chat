import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CATEGORIES, analyzeDocument, guessCategory } from './classify.js'
import type { Chapter } from './chapters.js'

const chapter = (title: string, body: string, index = 0): Chapter => ({
  index,
  title,
  level: 2,
  blocks: [{ type: 'paragraph', text: body }],
  charCount: body.length,
})

describe('guessCategory', () => {
  it('classifies by title keywords with a 3x weight', () => {
    expect(guessCategory('售后服务政策')).toBe('售后与退换')
    expect(guessCategory('配送与物流说明')).toBe('物流与配送')
    expect(guessCategory('Aurora 系列产品手册')).toBe('产品与规格')
  })

  it('falls back to body keywords', () => {
    expect(guessCategory('常见问题', '退货、换货与退款流程说明')).toBe('售后与退换')
  })

  it('prefers the title over a single body mention', () => {
    expect(guessCategory('物流说明', '正文顺带提到一次保修')).toBe('物流与配送')
  })

  it('returns the catch-all category when nothing matches', () => {
    expect(guessCategory('公司简介', '我们成立于 2015 年。')).toBe('公司与其他')
  })

  it('keeps the earlier category when two scores tie', () => {
    // "配送"(物流) and "发票"(价格) both score 3 on the title alone.
    expect(guessCategory('配送与发票说明')).toBe('价格与促销')
  })

  it('only ever returns a known category', () => {
    const categories = new Set<string>(CATEGORIES)
    for (const title of ['规格', '安装', '价格', '物流', '退货', '故障', '安全', '其它']) {
      expect(categories.has(guessCategory(title))).toBe(true)
    }
  })
})

describe('analyzeDocument', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('produces a heuristic analysis when no LLM is configured', async () => {
    const chapters = [
      chapter('技术规格', '40mm 动圈单元，蓝牙 5.3，续航 38 小时。重量 268 克。', 0),
      chapter('价格与购买', '售价 899 元，支持分期与发票。', 1),
    ]

    const result = await analyzeDocument({
      tenantId: 't1',
      title: 'Aurora 产品手册',
      chapters,
      language: 'zh-CN',
    })

    expect(result.category).toBe('产品与规格')
    expect(result.summary.length).toBeGreaterThan(0)
    expect(result.chapters).toHaveLength(2)
    expect(result.chapters[0]).toMatchObject({ index: 0, title: '技术规格' })
    expect(result.chapters[0]!.summary).toContain('40mm')
    expect(result.tags.length).toBeGreaterThan(0)
  })

  it('keeps the chapter count aligned with the input', async () => {
    const chapters = Array.from({ length: 5 }, (_, index) => chapter(`章节 ${index}`, `正文 ${index} 内容。`, index))

    const result = await analyzeDocument({ tenantId: 't1', title: '文档', chapters, language: 'zh-CN' })

    expect(result.chapters.map((item) => item.index)).toEqual([0, 1, 2, 3, 4])
  })
})
