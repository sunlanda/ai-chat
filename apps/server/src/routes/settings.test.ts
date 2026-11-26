import request from 'supertest'
import { beforeAll, describe, expect, it } from 'vitest'

import { authHeader, seedWorkspace, tenantHeaders, testApp, type Workspace } from '../test/helpers.js'

let workspace: Workspace

beforeAll(async () => {
  workspace = await seedWorkspace({ demo: false })
})

describe('GET /api/settings', () => {
  it('returns keys, settings, stats and a copy-paste embed snippet', async () => {
    const response = await request(testApp()).get('/api/settings').set(authHeader(workspace.token)).expect(200)

    expect(response.body.tenant).toMatchObject({
      publicKey: workspace.tenant.publicKey,
      secretKey: workspace.tenant.secretKey,
    })
    expect(response.body.settings.botName).toBeTruthy()
    expect(response.body.stats).toHaveProperty('chunks')
    expect(response.body.embed.snippet).toContain(`data-tenant="${workspace.tenant.publicKey}"`)
    expect(response.body.embed.scriptUrl).toMatch(/\/embed\/chat-widget\.js$/)
  })
})

describe('PATCH /api/settings', () => {
  it('updates branding fields', async () => {
    const response = await request(testApp())
      .patch('/api/settings')
      .set(authHeader(workspace.token))
      .send({
        botName: '小星',
        subtitle: '7×24 在线',
        themeColor: '#0d9488',
        defaultLocale: 'en-US',
        greeting: { 'zh-CN': '你好，我是小星。', 'en-US': 'Hi, I am Nova.' },
        quickReplies: { 'zh-CN': ['怎么退货？', '多久发货？'], 'en-US': ['Returns?'] },
      })
      .expect(200)

    expect(response.body.settings).toMatchObject({
      botName: '小星',
      subtitle: '7×24 在线',
      themeColor: '#0d9488',
      defaultLocale: 'en-US',
    })
    expect(response.body.settings.greeting['en-US']).toBe('Hi, I am Nova.')
    expect(response.body.settings.quickReplies['zh-CN']).toHaveLength(2)
  })

  it('persists the change for the public config endpoint', async () => {
    await request(testApp())
      .patch('/api/settings')
      .set(authHeader(workspace.token))
      .send({ botName: '小星', themeColor: '#0d9488' })
      .expect(200)

    const config = await request(testApp()).get('/api/public/config').set(tenantHeaders(workspace.tenant)).expect(200)

    expect(config.body.settings.botName).toBe('小星')
    expect(config.body.settings.themeColor).toBe('#0d9488')
  })

  it('clears the custom system prompt with null', async () => {
    await request(testApp())
      .patch('/api/settings')
      .set(authHeader(workspace.token))
      .send({ systemPrompt: '只说一句话。' })
      .expect(200)

    const response = await request(testApp())
      .patch('/api/settings')
      .set(authHeader(workspace.token))
      .send({ systemPrompt: null })
      .expect(200)

    expect(response.body.settings.systemPrompt).toBeNull()
  })

  it('rejects an invalid theme colour', async () => {
    const response = await request(testApp())
      .patch('/api/settings')
      .set(authHeader(workspace.token))
      .send({ themeColor: 'red' })
      .expect(400)

    expect(response.body.error.code).toBe('INVALID_COLOR')
  })

  it('rejects an unknown locale and an empty bot name', async () => {
    await request(testApp())
      .patch('/api/settings')
      .set(authHeader(workspace.token))
      .send({ defaultLocale: 'fr-FR' })
      .expect(400)

    await request(testApp())
      .patch('/api/settings')
      .set(authHeader(workspace.token))
      .send({ botName: '   ' })
      .expect(400)
  })

  it('caps quick replies at six entries', async () => {
    const response = await request(testApp())
      .patch('/api/settings')
      .set(authHeader(workspace.token))
      .send({ quickReplies: { 'zh-CN': ['1', '2', '3', '4', '5', '6', '7', '8'] } })
      .expect(200)

    expect(response.body.settings.quickReplies['zh-CN']).toHaveLength(6)
  })
})

describe('POST /api/settings/rotate-keys', () => {
  it('issues new keys and invalidates the old public key immediately', async () => {
    const before = workspace.tenant.publicKey

    const response = await request(testApp())
      .post('/api/settings/rotate-keys')
      .set(authHeader(workspace.token))
      .expect(200)

    expect(response.body.publicKey).not.toBe(before)
    expect(response.body.publicKey).toMatch(/^pk_live_/)

    await request(testApp()).get('/api/public/config').set({ 'X-Tenant-Key': before }).expect(401)
    await request(testApp()).get('/api/public/config').set({ 'X-Tenant-Key': response.body.publicKey }).expect(200)
  })
})
