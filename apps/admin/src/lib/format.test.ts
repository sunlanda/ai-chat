import { describe, expect, it } from 'vitest'

import { formatBytes, formatDateTime, formatNumber, formatRelative, formatScore, truncate } from './format'

describe('formatBytes', () => {
  it('handles zero and invalid input', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(-1)).toBe('0 B')
    expect(formatBytes(Number.NaN)).toBe('0 B')
  })

  it('scales by 1024 with one decimal below 10 units', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(30 * 1024 * 1024)).toBe('30 MB')
    expect(formatBytes(3.4 * 1024 * 1024)).toBe('3.4 MB')
  })
})

describe('formatNumber', () => {
  it('groups thousands the zh-CN way', () => {
    expect(formatNumber(1234)).toBe('1,234')
    expect(formatNumber(0)).toBe('0')
  })
})

describe('formatDateTime', () => {
  it('returns an em dash for empty values', () => {
    expect(formatDateTime(null)).toBe('—')
    expect(formatDateTime(undefined)).toBe('—')
  })

  it('formats a valid ISO timestamp', () => {
    const formatted = formatDateTime('2026-03-04T05:06:00.000Z')
    expect(formatted).toMatch(/2026/)
    expect(formatted).toMatch(/\d{2}:\d{2}/)
  })

  it('passes through unparsable values instead of throwing', () => {
    expect(formatDateTime('not-a-date')).toBe('not-a-date')
  })
})

describe('formatRelative', () => {
  const ago = (ms: number): string => new Date(Date.now() - ms).toISOString()

  it('describes recent timestamps in Chinese', () => {
    expect(formatRelative(ago(5_000))).toBe('刚刚')
    expect(formatRelative(ago(5 * 60_000))).toBe('5 分钟前')
    expect(formatRelative(ago(3 * 3_600_000))).toBe('3 小时前')
    expect(formatRelative(ago(2 * 86_400_000))).toBe('2 天前')
  })

  it('falls back to an absolute date for older timestamps', () => {
    expect(formatRelative(ago(90 * 86_400_000))).toMatch(/^\d{4}[/-]\d{2}[/-]\d{2}$/)
  })

  it('returns an em dash when there is no timestamp', () => {
    expect(formatRelative(null)).toBe('—')
  })
})

describe('truncate', () => {
  it('collapses whitespace and clips to the limit', () => {
    expect(truncate('  a\n\nb   c  ')).toBe('a b c')
    expect(truncate('x'.repeat(20), 5)).toBe('xxxxx…')
    expect(truncate('short', 20)).toBe('short')
  })
})

describe('formatScore', () => {
  it('keeps three decimals for retrieval inspection', () => {
    expect(formatScore(0.1534)).toBe('0.153')
    expect(formatScore(1)).toBe('1.000')
  })
})
