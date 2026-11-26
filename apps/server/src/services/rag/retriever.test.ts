import { beforeAll, describe, expect, it } from 'vitest'

import { insertDocument } from '../../db/repo/documents.js'
import { getSettings } from '../../db/repo/tenants.js'
import type { RetrievedChunk, TenantSettings } from '../../types.js'
import { ingestQueue } from '../ingest/queue.js'
import { storeKnowledgeFile } from '../uploads.js'
import { newId, nowIso } from '../../utils/id.js'
import { retrieve } from './retriever.js'
import { buildContextBlock, buildMessages, buildSystemPrompt, extractImages, toCitations } from './prompt.js'
import { seedWorkspace, type Workspace } from '../../test/helpers.js'

let demo: Workspace
let settings: TenantSettings

beforeAll(async () => {
  demo = await seedWorkspace()
  settings = getSettings(demo.tenant.id, demo.tenant.name)
}, 30_000)

describe('retrieve', () => {
  it('returns the most relevant chapters for a Chinese question', async () => {
    const chunks = await retrieve({ tenantId: demo.tenant.id, query: '耳机续航多久？', minScore: 0 })

    expect(chunks.length).toBeGreaterThan(0)
    expect(chunks[0]!.documentTitle).toContain('产品手册')
    expect(chunks[0]!.content.length).toBeGreaterThan(0)
    expect(chunks[0]!.score).toBeGreaterThan(0)
  })

  it('orders results by descending score and honours topK', async () => {
    const chunks = await retrieve({ tenantId: demo.tenant.id, query: '退货 退款 流程', topK: 2, minScore: 0 })

    expect(chunks.length).toBeLessThanOrEqual(2)
    const scores = chunks.map((chunk) => chunk.score)
    expect([...scores].sort((a, b) => b - a)).toEqual(scores)
  })

  it('finds the after-sales document for a warranty question', async () => {
    const chunks = await retrieve({ tenantId: demo.tenant.id, query: '保修期是多久', minScore: 0 })

    expect(chunks.some((chunk) => chunk.documentTitle.includes('售后'))).toBe(true)
  })

  it('drops hits below the score threshold', async () => {
    const chunks = await retrieve({ tenantId: demo.tenant.id, query: '耳机续航多久？', minScore: 0.99 })

    expect(chunks).toHaveLength(0)
  })

  it('returns nothing for a blank query', async () => {
    await expect(retrieve({ tenantId: demo.tenant.id, query: '   ' })).resolves.toEqual([])
  })

  it('never leaks chunks from another tenant', async () => {
    const other = await retrieve({ tenantId: 'tenant_does_not_exist', query: '耳机续航多久？', minScore: 0 })

    expect(other).toHaveLength(0)
  })

  it('can scope retrieval to a single document', async () => {
    const docs = await retrieve({ tenantId: demo.tenant.id, query: '耳机续航多久？', minScore: 0 })
    const target = docs[0]!.documentId

    const scoped = await retrieve({
      tenantId: demo.tenant.id,
      query: '耳机续航多久？',
      documentId: target,
      minScore: 0,
    })

    expect(scoped.length).toBeGreaterThan(0)
    expect(scoped.every((chunk) => chunk.documentId === target)).toBe(true)
  })

  it('indexes a freshly uploaded document for its owning tenant only', async () => {
    const id = newId('doc')
    const body = Buffer.from('# 退换货细则\n\n支持 30 天无理由退货，退款将在 3 个工作日内完成。', 'utf8')
    const { key, size } = await storeKnowledgeFile(demo.tenant.id, id, 'returns.md', body, 'text/markdown')

    insertDocument({
      id,
      tenantId: demo.tenant.id,
      title: '退换货细则',
      filename: 'returns.md',
      mime: 'text/markdown',
      size,
      storageKey: key,
      createdAt: nowIso(),
    })
    ingestQueue.enqueue(id, demo.tenant.id)
    await ingestQueue.idle()

    const hits = await retrieve({ tenantId: demo.tenant.id, query: '退款几个工作日', minScore: 0 })
    expect(hits.some((chunk) => chunk.documentId === id)).toBe(true)
  }, 20_000)
})

describe('prompt helpers', () => {
  const chunk = (overrides: Partial<RetrievedChunk> = {}): RetrievedChunk => ({
    chunkId: 'c1',
    documentId: 'd1',
    documentTitle: '产品手册',
    chapterTitle: '技术规格',
    chapterIndex: 1,
    content: '【技术规格】续航 38 小时。![实拍图](/samples/aurora-headphones.png)',
    score: 0.42,
    ...overrides,
  })

  it('numbers citations in retrieval order', () => {
    const citations = toCitations([chunk(), chunk({ chunkId: 'c2', documentTitle: '售后政策', chapterTitle: null })])

    expect(citations).toEqual([
      expect.objectContaining({ index: 1, documentTitle: '产品手册', chapterTitle: '技术规格' }),
      expect.objectContaining({ index: 2, documentTitle: '售后政策', chapterTitle: null }),
    ])
    expect(citations[0]!.snippet.length).toBeGreaterThan(0)
  })

  it('builds a context block that labels every passage', () => {
    const block = buildContextBlock([chunk()], 'zh-CN')

    expect(block).toContain('产品手册')
    expect(block).toContain('技术规格')
    expect(block).toContain('续航 38 小时')
  })

  it('explains an empty knowledge base instead of sending an empty prompt', () => {
    expect(buildContextBlock([], 'zh-CN')).toContain('没有检索到')
    expect(buildContextBlock([], 'en-US')).toContain('No relevant knowledge')
  })

  it('injects the tenant persona and the citation rule into the system prompt', () => {
    const zh = buildSystemPrompt(settings, 'zh-CN')
    expect(zh).toContain(settings.botName)
    expect(zh).toMatch(/引用|出处/)

    const en = buildSystemPrompt(settings, 'en-US')
    expect(en).toMatch(/cite sources/i)
  })

  it('respects a custom system prompt when the tenant sets one', () => {
    const custom = buildSystemPrompt({ ...settings, systemPrompt: '你只会说一句话。' }, 'zh-CN')
    expect(custom).toContain('你只会说一句话。')
  })

  it('keeps the last history turns ahead of the current question', () => {
    const messages = buildMessages({
      settings,
      locale: 'zh-CN',
      question: '那保修呢？',
      chunks: [chunk()],
      history: [
        { role: 'user', content: '续航多久' },
        { role: 'assistant', content: '38 小时' },
      ],
    })

    expect(messages.at(-1)).toMatchObject({ role: 'user' })
    expect(messages.at(-1)!.content).toContain('那保修呢？')
    expect(messages.some((message) => message.content === '38 小时')).toBe(true)
  })

  it('extracts inline images so the UI can render them', () => {
    const images = extractImages([chunk()])

    expect(images).toEqual([{ url: '/samples/aurora-headphones.png', alt: '实拍图' }])
  })

  it('ignores non-image markdown links', () => {
    expect(extractImages([chunk({ content: '[文档](https://example.com/a.pdf)' })])).toHaveLength(0)
  })
})
