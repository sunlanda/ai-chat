import request from 'supertest'
import { beforeAll, describe, expect, it } from 'vitest'

import { getDocument } from '../db/repo/documents.js'
import { ingestQueue } from '../services/ingest/queue.js'
import {
  authHeader,
  createSecondWorkspace,
  seedWorkspace,
  tenantHeaders,
  testApp,
  waitFor,
  type Workspace,
} from '../test/helpers.js'

let workspace: Workspace

const markdown = (title: string, body: string): Buffer =>
  Buffer.from(`# ${title}\n\n## 第一节\n\n${body}\n\n## 第二节\n\n补充说明：${body}`, 'utf8')

const uploadFiles = (files: Array<{ name: string; content: Buffer }>) => {
  const agent = request(testApp()).post('/api/documents/batch').set(authHeader(workspace.token))
  for (const file of files) {
    agent.attach('files', file.content, { filename: file.name, contentType: 'text/markdown' })
  }
  return agent
}

beforeAll(async () => {
  workspace = await seedWorkspace({ demo: false })
})

describe('POST /api/documents/batch', () => {
  it('accepts several files, stores them and queues the learning pipeline', async () => {
    const response = await uploadFiles([
      { name: 'warranty.md', content: markdown('保修政策', '整机保修 12 个月，配件保修 3 个月。') },
      { name: 'shipping.md', content: markdown('配送说明', '下单后 24 小时内发货，偏远地区顺丰到付。') },
    ]).expect(202)

    expect(response.body.documents).toHaveLength(2)
    expect(response.body.documents[0]).toMatchObject({ status: 'queued', title: 'warranty' })
    expect(response.body.documents[0].storageKey).toContain(workspace.tenant.id)

    await ingestQueue.idle()

    const documentId = response.body.documents[0].id as string
    const learned = getDocument(workspace.tenant.id, documentId)!
    expect(learned.status).toBe('ready')
    expect(learned.progress).toBe(100)
    expect(learned.chapterCount ?? learned.chapters.length).toBeTruthy()
    expect(learned.chunkCount).toBeGreaterThan(0)
    expect(learned.category).toBe('售后与退换')
  }, 20_000)

  it('rejects a request without files', async () => {
    await request(testApp()).post('/api/documents/batch').set(authHeader(workspace.token)).expect(400)
  })

  it('rejects unsupported file types', async () => {
    await request(testApp())
      .post('/api/documents/batch')
      .set(authHeader(workspace.token))
      .attach('files', Buffer.from([1, 2, 3]), { filename: 'photo.png', contentType: 'image/png' })
      .expect(415)
  })

  it('requires an admin token', async () => {
    await request(testApp()).post('/api/documents/batch').expect(401)
  })
})

describe('document reads', () => {
  it('lists documents with pagination metadata', async () => {
    const response = await request(testApp())
      .get('/api/documents?page=1&pageSize=10')
      .set(authHeader(workspace.token))
      .expect(200)

    expect(response.body.total).toBeGreaterThanOrEqual(2)
    expect(response.body).toMatchObject({ page: 1, pageSize: 10 })
    expect(response.body.items[0]).toHaveProperty('chapters')
  })

  it('filters by search query', async () => {
    const response = await request(testApp())
      .get('/api/documents?q=配送')
      .set(authHeader(workspace.token))
      .expect(200)

    expect(response.body.items.length).toBeGreaterThan(0)
    expect(
      response.body.items.every((item: { title: string; filename: string; category: string | null }) =>
        `${item.title}${item.filename}${item.category ?? ''}`.includes('配送'),
      ),
    ).toBe(true)
  })

  it('rejects an unknown status filter', async () => {
    await request(testApp()).get('/api/documents?status=exploded').set(authHeader(workspace.token)).expect(400)
  })

  it('returns the document detail with preview chunks and jobs', async () => {
    const list = await request(testApp()).get('/api/documents').set(authHeader(workspace.token))
    const id = list.body.items[0].id as string

    const response = await request(testApp())
      .get(`/api/documents/${id}`)
      .set(authHeader(workspace.token))
      .expect(200)

    expect(response.body.document.id).toBe(id)
    expect(response.body.previewChunks.length).toBeGreaterThan(0)
    expect(response.body.jobs[0].status).toBe('succeeded')
  })

  it('paginates chunks', async () => {
    const list = await request(testApp()).get('/api/documents').set(authHeader(workspace.token))
    const id = list.body.items[0].id as string

    const response = await request(testApp())
      .get(`/api/documents/${id}/chunks?limit=1&offset=0`)
      .set(authHeader(workspace.token))
      .expect(200)

    expect(response.body.items).toHaveLength(1)
    expect(response.body.total).toBeGreaterThan(0)
  })

  it('404s for an unknown document', async () => {
    await request(testApp()).get('/api/documents/doc_missing').set(authHeader(workspace.token)).expect(404)
  })
})

describe('relearn and delete', () => {
  it('re-queues a finished document', async () => {
    const list = await request(testApp()).get('/api/documents').set(authHeader(workspace.token))
    const id = list.body.items[0].id as string

    const response = await request(testApp())
      .post(`/api/documents/${id}/relearn`)
      .set(authHeader(workspace.token))
      .expect(202)

    expect(response.body).toMatchObject({ documentId: id })
    expect(response.body.jobId).toEqual(expect.any(String))

    await ingestQueue.idle()
    await waitFor(() => getDocument(workspace.tenant.id, id)?.status === 'ready')
  }, 20_000)

  it('deletes a document together with its chunks', async () => {
    const created = await uploadFiles([
      { name: 'temp.md', content: markdown('临时文档', '这份文档马上会被删除，用于验证删除逻辑。') },
    ]).expect(202)
    const id = created.body.documents[0].id as string
    await ingestQueue.idle()

    const before = await request(testApp()).get(`/api/documents/${id}/chunks`).set(authHeader(workspace.token))
    expect(before.body.total).toBeGreaterThan(0)

    await request(testApp()).delete(`/api/documents/${id}`).set(authHeader(workspace.token)).expect(204)

    await request(testApp()).get(`/api/documents/${id}`).set(authHeader(workspace.token)).expect(404)
  }, 20_000)
})

describe('tenant isolation', () => {
  it('never shows another tenant’s documents', async () => {
    const other = await createSecondWorkspace('isolation')

    const response = await request(testApp()).get('/api/documents').set(authHeader(other.token)).expect(200)

    expect(response.body.total).toBe(0)
    expect(response.body.items).toEqual([])
  })

  it('cannot read a document belonging to another tenant', async () => {
    const mine = await request(testApp()).get('/api/documents').set(authHeader(workspace.token))
    const id = mine.body.items[0].id as string
    const other = await createSecondWorkspace('intruder')

    await request(testApp()).get(`/api/documents/${id}`).set(authHeader(other.token)).expect(404)
    await request(testApp()).delete(`/api/documents/${id}`).set(authHeader(other.token)).expect(404)
  })

  it('scopes the public chat endpoint by tenant key', async () => {
    const other = await createSecondWorkspace('publickey')

    const response = await request(testApp())
      .post('/api/public/chat')
      .set(tenantHeaders(other.tenant))
      .send({ message: '保修多久？', locale: 'zh-CN' })
      .expect(200)

    const body = response.text
    expect(body).toContain('event: meta')
    // A tenant with an empty knowledge base must not receive the demo citations.
    expect(body).not.toContain('aurora-product-manual')

    void tenantHeaders
  }, 20_000)
})
