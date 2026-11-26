import { describe, expect, it } from 'vitest'
import { parseInline, parseRichText, plainText } from './format'

describe('parseInline', () => {
  it('returns a single text token for plain text', () => {
    expect(parseInline('hello world')).toEqual([{ type: 'text', value: 'hello world' }])
  })

  it('extracts bold segments', () => {
    expect(parseInline('价格是 **¥899** 起')).toEqual([
      { type: 'text', value: '价格是 ' },
      { type: 'strong', value: '¥899' },
      { type: 'text', value: ' 起' },
    ])
  })

  it('extracts inline code segments', () => {
    expect(parseInline('订单 `SO123` 已发货')).toEqual([
      { type: 'text', value: '订单 ' },
      { type: 'code', value: 'SO123' },
      { type: 'text', value: ' 已发货' },
    ])
  })

  it('keeps raw html as plain text (no injection)', () => {
    expect(parseInline('<img src=x onerror=alert(1)>')).toEqual([
      { type: 'text', value: '<img src=x onerror=alert(1)>' },
    ])
  })

  it('handles bold at the very start and end', () => {
    expect(parseInline('**a** b **c**')).toEqual([
      { type: 'strong', value: 'a' },
      { type: 'text', value: ' b ' },
      { type: 'strong', value: 'c' },
    ])
  })
})

describe('parseRichText', () => {
  it('splits paragraphs on blank lines', () => {
    const blocks = parseRichText('第一段\n第二行\n\n第二段')
    expect(blocks).toHaveLength(2)
    expect(blocks[0]).toMatchObject({ type: 'paragraph' })
    expect(plainText(blocks[0] ? [blocks[0]] : [])).toBe('第一段\n第二行')
    expect(plainText(blocks[1] ? [blocks[1]] : [])).toBe('第二段')
  })

  it('detects dash, bullet and ordered list items', () => {
    const blocks = parseRichText('- one\n• two\n1. three\n2) four')
    expect(blocks.map((block) => block.type)).toEqual(['bullet', 'bullet', 'bullet', 'bullet'])
    expect(blocks.map((block) => plainText([block]))).toEqual(['one', 'two', 'three', 'four'])
  })

  it('keeps a bullet list separated from the following paragraph', () => {
    const blocks = parseRichText('- a\n- b\n\n结束')
    expect(blocks.map((block) => block.type)).toEqual(['bullet', 'bullet', 'paragraph'])
  })

  it('turns markdown block quotes into quote blocks', () => {
    const blocks = parseRichText('来源如下：\n\n> 续航 38 小时。\n> 开启降噪为 28 小时。\n\n以上。')

    expect(blocks.map((block) => block.type)).toEqual(['paragraph', 'quote', 'paragraph'])
    expect(plainText([blocks[1]!])).toBe('续航 38 小时。\n开启降噪为 28 小时。')
  })

  it('returns an empty array for empty input', () => {
    expect(parseRichText('')).toEqual([])
    expect(parseRichText('\n\n')).toEqual([])
  })

  it('preserves the exact text of the source', () => {
    const source = '你好呀 👋\n\n- **订单** 物流\n- 价格 `¥899`\n\n还有问题吗？'
    expect(plainText(parseRichText(source))).toBe('你好呀 👋\n订单 物流\n价格 ¥899\n还有问题吗？')
  })
})
