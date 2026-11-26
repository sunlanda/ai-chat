import { describe, expect, it } from 'vitest'

import { AppError } from '../../errors.js'
import {
  blocksFromHtml,
  blocksFromMarkdown,
  blocksFromPlainText,
  detectKind,
  detectLanguage,
  extractDocument,
} from './extract.js'

describe('detectKind', () => {
  it('maps extensions to document kinds', () => {
    expect(detectKind('manual.pdf', 'application/pdf')).toBe('pdf')
    expect(detectKind('manual.PDF', '')).toBe('pdf')
    expect(detectKind('spec.docx', '')).toBe('docx')
    expect(detectKind('notes.md', '')).toBe('markdown')
    expect(detectKind('faq.markdown', '')).toBe('markdown')
    expect(detectKind('readme.txt', '')).toBe('text')
  })

  it('falls back to the mime type when the extension is unknown', () => {
    expect(detectKind('upload', 'application/pdf')).toBe('pdf')
    expect(detectKind('upload', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')).toBe('docx')
    expect(detectKind('upload', 'text/markdown; charset=utf-8')).toBe('markdown')
    expect(detectKind('upload', 'text/plain')).toBe('text')
  })

  it('rejects unsupported files with a 415 AppError', () => {
    try {
      detectKind('photo.png', 'image/png')
      throw new Error('should have thrown')
    } catch (error) {
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).status).toBe(415)
      expect((error as AppError).code).toBe('UNSUPPORTED_FILE_TYPE')
    }
  })
})

describe('detectLanguage', () => {
  it('treats mostly-CJK text as Chinese', () => {
    expect(detectLanguage('这是一份产品说明书，包含规格与保修政策。')).toBe('zh-CN')
  })

  it('treats mostly-Latin text as English', () => {
    expect(detectLanguage('This manual describes the warranty policy in detail.')).toBe('en-US')
  })

  it('defaults to Chinese when there is no letter at all', () => {
    expect(detectLanguage('123 ---')).toBe('zh-CN')
  })
})

describe('blocksFromMarkdown', () => {
  it('keeps heading levels and merges wrapped lines into one paragraph', () => {
    const blocks = blocksFromMarkdown(
      ['# 产品手册', '', '## 技术规格', '续航 38 小时，', '重量 268 克。', '', '### 充电', 'USB-C 快充。'].join('\n'),
    )

    expect(blocks).toEqual([
      { type: 'heading', text: '产品手册', level: 1 },
      { type: 'heading', text: '技术规格', level: 2 },
      { type: 'paragraph', text: '续航 38 小时， 重量 268 克。' },
      { type: 'heading', text: '充电', level: 3 },
      { type: 'paragraph', text: 'USB-C 快充。' },
    ])
  })

  it('drops page numbers and footers', () => {
    const blocks = blocksFromMarkdown(['第一段内容。', '', '- 12 -', '', 'Page 3 of 20', '', '第二段内容。'].join('\n'))

    expect(blocks.map((block) => block.text)).toEqual(['第一段内容。', '第二段内容。'])
  })

  it('ignores heading-like lines inside fenced code blocks', () => {
    const blocks = blocksFromMarkdown(['```bash', '# 这是注释，不是标题', 'npm run build', '```'].join('\n'))

    expect(blocks.filter((block) => block.type === 'heading')).toHaveLength(0)
  })
})

describe('blocksFromPlainText', () => {
  it('splits on blank lines and skips page furniture', () => {
    const blocks = blocksFromPlainText('第一段。\n\n第二段。\n\n第 2 页 共 8 页\n\n第三段。')

    expect(blocks).toEqual([
      { type: 'paragraph', text: '第一段。' },
      { type: 'paragraph', text: '第二段。' },
      { type: 'paragraph', text: '第三段。' },
    ])
  })
})

describe('blocksFromHtml', () => {
  it('maps mammoth output to headings and paragraphs and decodes entities', () => {
    const blocks = blocksFromHtml(
      '<h1>售后政策</h1><p>支持&nbsp;7 天无理由退货 &amp; 换货。</p><h2>运费</h2><p>由我们承担。</p>',
    )

    expect(blocks).toEqual([
      { type: 'heading', text: '售后政策', level: 1 },
      { type: 'paragraph', text: '支持 7 天无理由退货 & 换货。' },
      { type: 'heading', text: '运费', level: 2 },
      { type: 'paragraph', text: '由我们承担。' },
    ])
  })

  it('drops empty paragraphs and nested markup noise', () => {
    const blocks = blocksFromHtml('<p></p><p><strong></strong></p><p>有内容</p>')

    expect(blocks).toEqual([{ type: 'paragraph', text: '有内容' }])
  })
})

describe('extractDocument', () => {
  it('extracts markdown with language and 0 pages', async () => {
    const buffer = Buffer.from('# 标题\n\n## 章节\n\n这里是正文内容。', 'utf8')
    const result = await extractDocument(buffer, 'doc.md', 'text/markdown')

    expect(result.language).toBe('zh-CN')
    expect(result.pageCount).toBe(0)
    expect(result.blocks.some((block) => block.type === 'heading')).toBe(true)
  })

  it('extracts plain text files', async () => {
    const buffer = Buffer.from('Warranty covers 12 months.\n\nShipping takes 3 days.', 'utf8')
    const result = await extractDocument(buffer, 'warranty.txt', 'text/plain')

    expect(result.language).toBe('en-US')
    expect(result.blocks).toHaveLength(2)
  })
})
