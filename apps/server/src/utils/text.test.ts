import { describe, expect, it } from 'vitest'
import { tokenize } from './text.js'

describe('tokenize', () => {
  it('never loses characters', () => {
    const text = '你好呀 👋 Aurora 耳机 售价 ¥899！\n- 续航 32 小时'
    expect(tokenize(text).join('')).toBe(text)
  })

  it('emits CJK characters one at a time', () => {
    expect(tokenize('你好')).toEqual(['你', '好'])
  })

  it('keeps latin words together', () => {
    expect(tokenize('hello world')).toEqual(['hello', ' ', 'world'])
  })

  it('keeps numbers, punctuation and emoji addressable', () => {
    expect(tokenize('¥899')).toEqual(['¥', '899'])
  })
})
