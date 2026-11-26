import { afterEach, describe, expect, it, vi } from 'vitest'
import { detectLocale, LOCALE_STORAGE_KEY, readStoredLocale, translate } from './index'
import { enUS } from './en-US'
import { zhCN } from './zh-CN'

describe('dictionaries', () => {
  it('contain exactly the same keys', () => {
    expect(Object.keys(enUS).sort()).toEqual(Object.keys(zhCN).sort())
  })

  it('have no empty translations', () => {
    for (const [key, value] of Object.entries(zhCN)) {
      expect(value.trim(), `zh-CN.${key}`).not.toBe('')
    }
    for (const [key, value] of Object.entries(enUS)) {
      expect(value.trim(), `en-US.${key}`).not.toBe('')
    }
  })
})

describe('translate', () => {
  it('returns copy for the requested locale', () => {
    expect(translate('zh-CN', 'composer.send')).toBe('发送')
    expect(translate('en-US', 'composer.send')).toBe('Send')
  })

  it('interpolates named parameters and supports repeats', () => {
    expect(translate('zh-CN', 'composer.counter', { count: 2 })).toBe('2/3')
  })

  it('falls back to the key when a translation is missing', () => {
    expect(translate('en-US', 'not.a.key' as never)).toBe('not.a.key')
  })
})

describe('locale detection', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    window.localStorage.clear()
  })

  it('detects Chinese browsers', () => {
    vi.stubGlobal('navigator', { language: 'zh-CN' })
    expect(detectLocale()).toBe('zh-CN')
  })

  it('falls back to English for other languages', () => {
    vi.stubGlobal('navigator', { language: 'fr-FR' })
    expect(detectLocale()).toBe('en-US')
  })

  it('reads a stored preference and ignores junk values', () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en-US')
    expect(readStoredLocale()).toBe('en-US')
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'klingon')
    expect(readStoredLocale()).toBeNull()
  })
})
