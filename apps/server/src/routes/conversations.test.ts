import request from 'supertest'
import { beforeAll, describe, expect, it } from 'vitest'

import { authHeader, createSecondWorkspace, seedWorkspace, tenantHeaders, testApp, type Workspace } from '../test/helpers.js'

let workspace: Workspace

/** Runs one Q&A turn through the public endpoint so a conversation exists. */
const chat = async (message: string, sessionId = 'sess_conv_test'): Promise<void> => {
  await request(testApp())
    .post('/api/public/chat')
    .set(tenantHeaders(workspace.tenant))
    .send({ message, locale: 'zh-CN', sessionId })
}

beforeAll(async () => {
  workspace = await seedWorkspace()
  await chat('耳机续航多久？')
  await chat('那怎么申请退货？')
}, 40_000)

describe('GET /api/conversations', () => {
  it('lists conversations with message counts', async () => {
    const response = await request(testApp())
      .get('/api/conversations')
      .set(authHeader(workspace.token))
      .expect(200)

    expect(response.body.total).toBeGreaterThanOrEqual(1)
    const conversation = response.body.items[0]
    expect(conversation).toMatchObject({
      sessionId: 'sess_conv_test',
      channel: 'widget',
      locale: 'zh-CN',
    })
    expect(conversation.messageCount).toBe(4)
  })

  it('paginates', async () => {
    const response = await request(testApp())
      .get('/api/conversations?page=1&pageSize=1')
      .set(authHeader(workspace.token))
      .expect(200)

    expect(response.body.items).toHaveLength(1)
    expect(response.body.pageSize).toBe(1)
  })
})

describe('GET /api/conversations/:id', () => {
  it('returns the transcript with citations attached to assistant turns', async () => {
    const list = await request(testApp()).get('/api/conversations').set(authHeader(workspace.token))
    const id = list.body.items[0].id as string

    const response = await request(testApp())
      .get(`/api/conversations/${id}`)
      .set(authHeader(workspace.token))
      .expect(200)

    expect(response.body.conversation.id).toBe(id)
    expect(response.body.messages).toHaveLength(4)
    expect(response.body.messages[0]).toMatchObject({ role: 'user', content: '耳机续航多久？' })

    const assistant = response.body.messages[1]
    expect(assistant.role).toBe('assistant')
    expect(assistant.content.length).toBeGreaterThan(0)
    expect(assistant.citations.length).toBeGreaterThan(0)
  })

  it('404s for an unknown conversation', async () => {
    await request(testApp()).get('/api/conversations/conv_missing').set(authHeader(workspace.token)).expect(404)
  })

  it('does not expose another tenant’s conversations', async () => {
    const list = await request(testApp()).get('/api/conversations').set(authHeader(workspace.token))
    const id = list.body.items[0].id as string
    const other = await createSecondWorkspace('nosey')

    await request(testApp()).get(`/api/conversations/${id}`).set(authHeader(other.token)).expect(404)

    const otherList = await request(testApp()).get('/api/conversations').set(authHeader(other.token))
    expect(otherList.body.total).toBe(0)
  })
})

describe('playground', () => {
  it('POST /api/playground/retrieve returns scored chunks', async () => {
    const response = await request(testApp())
      .post('/api/playground/retrieve')
      .set(authHeader(workspace.token))
      .send({ query: '耳机续航多久？', topK: 3 })
      .expect(200)

    expect(response.body.query).toBe('耳机续航多久？')
    expect(response.body.chunks.length).toBeGreaterThan(0)
    expect(response.body.chunks.length).toBeLessThanOrEqual(3)
    expect(response.body.chunks[0]).toMatchObject({
      chunkId: expect.any(String),
      documentTitle: expect.any(String),
      score: expect.any(Number),
    })
  })

  it('rejects an empty query', async () => {
    await request(testApp())
      .post('/api/playground/retrieve')
      .set(authHeader(workspace.token))
      .send({ query: '   ' })
      .expect(400)
  })

  it('POST /api/playground/chat streams the same protocol as the widget', async () => {
    const response = await request(testApp())
      .post('/api/playground/chat')
      .set(authHeader(workspace.token))
      .send({ message: '保修多久？', locale: 'zh-CN' })
      .expect(200)

    expect(response.text).toContain('event: meta')
    expect(response.text).toContain('event: delta')
    expect(response.text).toContain('event: done')
  })
})
