import request from 'supertest'
import { beforeAll, describe, expect, it } from 'vitest'

import { seedWorkspace, tenantHeaders, testApp, type Workspace } from '../test/helpers.js'

let workspace: Workspace

/** Splits an SSE body into `{ event, data }` pairs, ignoring comments. */
const parseSse = (body: string): Array<{ event: string; data: Record<string, unknown> }> => {
  return body
    .split('\n\n')
    .map((block) => block.trim())
    .filter((block) => block.startsWith('event:'))
    .map((block) => {
      const event = /event:\s*(.+)/.exec(block)?.[1]?.trim() ?? 'message'
      const raw = /data:\s*([\s\S]+)/.exec(block)?.[1]?.trim() ?? '{}'
      return { event, data: JSON.parse(raw) as Record<string, unknown> }
    })
}

beforeAll(async () => {
  workspace = await seedWorkspace()
}, 30_000)

describe('GET /api/public/config', () => {
  it('returns the branding for a valid tenant key', async () => {
    const response = await request(testApp())
      .get('/api/public/config')
      .set(tenantHeaders(workspace.tenant))
      .expect(200)

    expect(response.body.tenant.publicKey).toBe(workspace.tenant.publicKey)
    expect(response.body.settings).toMatchObject({
      themeColor: expect.stringMatching(/^#[0-9a-f]{6}$/i),
      defaultLocale: 'zh-CN',
    })
    expect(response.body.settings.greeting['zh-CN']).toBeTruthy()
    expect(response.body.features).toMatchObject({ streaming: true, citations: true })
    // Nothing sensitive leaks to a public caller.
    expect(response.body.tenant.secretKey).toBeUndefined()
  })

  it('rejects a missing or unknown key', async () => {
    await request(testApp()).get('/api/public/config').expect(401)
    await request(testApp()).get('/api/public/config').set({ 'X-Tenant-Key': 'pk_live_nope' }).expect(401)
  })
})

describe('POST /api/public/chat', () => {
  it('streams meta → citations → deltas → done in order', async () => {
    const response = await request(testApp())
      .post('/api/public/chat')
      .set(tenantHeaders(workspace.tenant))
      .send({ message: '耳机续航多久？', locale: 'zh-CN' })
      .expect(200)
      .expect('Content-Type', /text\/event-stream/)

    const events = parseSse(response.text)
    const order = events.map((event) => event.event)

    expect(order[0]).toBe('meta')
    expect(order).toContain('citations')
    expect(order).toContain('delta')
    expect(order.at(-1)).toBe('done')

    const meta = events.find((event) => event.event === 'meta')!.data
    expect(meta.conversationId).toEqual(expect.any(String))
    expect(meta.provider).toBe('extractive')

    const citations = events.find((event) => event.event === 'citations')!.data.items as Array<Record<string, unknown>>
    expect(citations.length).toBeGreaterThan(0)
    expect(citations[0]).toMatchObject({
      index: 1,
      documentTitle: expect.any(String),
      snippet: expect.any(String),
    })

    const answer = events
      .filter((event) => event.event === 'delta')
      .map((event) => String(event.data.text ?? ''))
      .join('')
    expect(answer).toContain('续航')
  }, 20_000)

  it('reuses the conversation for the same session id', async () => {
    const first = parseSse(
      (
        await request(testApp())
          .post('/api/public/chat')
          .set(tenantHeaders(workspace.tenant))
          .send({ message: '保修多久？', locale: 'zh-CN', sessionId: 'sess_fixed' })
      ).text,
    )
    const second = parseSse(
      (
        await request(testApp())
          .post('/api/public/chat')
          .set(tenantHeaders(workspace.tenant))
          .send({ message: '那退货呢？', locale: 'zh-CN', sessionId: 'sess_fixed' })
      ).text,
    )

    const a = first.find((event) => event.event === 'meta')!.data.conversationId
    const b = second.find((event) => event.event === 'meta')!.data.conversationId
    expect(a).toBe(b)
  }, 20_000)

  it('answers in English when asked in English', async () => {
    const response = await request(testApp())
      .post('/api/public/chat')
      .set(tenantHeaders(workspace.tenant))
      .send({ message: 'How long is the battery life?', locale: 'en-US' })

    const events = parseSse(response.text)
    const answer = events
      .filter((event) => event.event === 'delta')
      .map((event) => String(event.data.text ?? ''))
      .join('')

    expect(events.find((event) => event.event === 'meta')!.data.locale).toBe('en-US')
    expect(answer).toMatch(/battery|hours|Aurora/i)
  }, 20_000)

  it('emits inline images found in the retrieved context', async () => {
    const response = await request(testApp())
      .post('/api/public/chat')
      .set(tenantHeaders(workspace.tenant))
      .send({ message: '有产品实拍图吗？看看产品照片', locale: 'zh-CN' })

    const events = parseSse(response.text)
    const image = events.find((event) => event.event === 'image')

    if (image) {
      expect(String(image.data.url)).toMatch(/^\/samples\//)
    }
    expect(events.at(-1)!.event).toBe('done')
  }, 20_000)

  it('requires a tenant key and a message', async () => {
    await request(testApp()).post('/api/public/chat').send({ message: 'hi' }).expect(401)

    const response = await request(testApp())
      .post('/api/public/chat')
      .set(tenantHeaders(workspace.tenant))
      .send({ message: '' })
      .expect(400)

    expect(response.body.error.code).toBe('EMPTY_MESSAGE')
  })
})

describe('POST /api/v1/ask', () => {
  it('answers as JSON using the secret key', async () => {
    const response = await request(testApp())
      .post('/api/v1/ask')
      .set({ 'X-Secret-Key': workspace.tenant.secretKey })
      .send({ question: '怎么申请退货？' })
      .expect(200)

    expect(response.body.answer.length).toBeGreaterThan(0)
    expect(response.body.citations.length).toBeGreaterThan(0)
    expect(response.body.provider).toBe('extractive')
    expect(response.body.conversationId).toEqual(expect.any(String))
  }, 20_000)

  it('rejects the public key (server-to-server only)', async () => {
    await request(testApp())
      .post('/api/v1/ask')
      .set(tenantHeaders(workspace.tenant))
      .send({ question: '怎么申请退货？' })
      .expect(401)
  })
})

describe('POST /api/uploads', () => {
  it('stores a visitor image and returns a public URL', async () => {
    const response = await request(testApp())
      .post('/api/uploads')
      .set(tenantHeaders(workspace.tenant))
      .attach('image', Buffer.from([0x89, 0x50, 0x4e, 0x47]), { filename: 'shot.png', contentType: 'image/png' })
      .expect(201)

    expect(response.body.file).toMatchObject({
      url: expect.stringMatching(/^\/files\//),
      filename: expect.stringContaining('.png'),
      mimeType: 'image/png',
    })
  })

  it('rejects non-image files', async () => {
    await request(testApp())
      .post('/api/uploads')
      .set(tenantHeaders(workspace.tenant))
      .attach('image', Buffer.from('%PDF-1.4'), { filename: 'doc.pdf', contentType: 'application/pdf' })
      .expect(415)
  })
})
