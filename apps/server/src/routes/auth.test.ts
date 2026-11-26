import request from 'supertest'
import { beforeAll, describe, expect, it } from 'vitest'

import { config } from '../config.js'
import { authHeader, seedWorkspace, testApp, type Workspace } from '../test/helpers.js'

let workspace: Workspace

beforeAll(async () => {
  workspace = await seedWorkspace({ demo: false })
})

describe('POST /api/auth/login', () => {
  it('returns a token, the user and the tenant', async () => {
    const response = await request(testApp())
      .post('/api/auth/login')
      .send({ email: config.auth.adminEmail, password: config.auth.adminPassword })
      .expect(200)

    expect(response.body.token).toEqual(expect.any(String))
    expect(response.body.user).toMatchObject({ email: config.auth.adminEmail, role: 'owner' })
    expect(response.body.tenant).toMatchObject({ slug: 'demo' })
    expect(response.body.tenant.publicKey).toMatch(/^pk_live_/)
  })

  it('rejects a wrong password with 401', async () => {
    const response = await request(testApp())
      .post('/api/auth/login')
      .send({ email: config.auth.adminEmail, password: 'nope' })
      .expect(401)

    expect(response.body.error.code).toBe('INVALID_CREDENTIALS')
  })

  it('rejects an unknown email with the same error (no user enumeration)', async () => {
    const response = await request(testApp())
      .post('/api/auth/login')
      .send({ email: 'ghost@test.local', password: 'whatever' })
      .expect(401)

    expect(response.body.error.code).toBe('INVALID_CREDENTIALS')
  })

  it('validates the body', async () => {
    const response = await request(testApp()).post('/api/auth/login').send({ email: 42 }).expect(400)

    expect(response.body.error.code).toBe('INVALID_CREDENTIALS')
  })
})

describe('GET /api/auth/me', () => {
  it('returns the profile, settings and stats for a valid token', async () => {
    const response = await request(testApp()).get('/api/auth/me').set(authHeader(workspace.token)).expect(200)

    expect(response.body.user.email).toBe(config.auth.adminEmail)
    expect(response.body.settings.botName).toBeTruthy()
    expect(response.body.settings.greeting['zh-CN']).toBeTruthy()
    expect(response.body.stats).toMatchObject({ documents: 0, chunks: 0, conversations: 0 })
  })

  it('requires a bearer token', async () => {
    await request(testApp()).get('/api/auth/me').expect(401)
  })

  it('rejects a tampered token', async () => {
    const [version, payload, signature] = workspace.token.split('.')
    const forged = `${version}.${payload}.${signature?.slice(0, -2)}xx`

    await request(testApp()).get('/api/auth/me').set(authHeader(forged)).expect(401)
  })
})

describe('admin surface protection', () => {
  const protectedRoutes: Array<[string, 'get' | 'post' | 'patch' | 'delete']> = [
    ['/api/documents', 'get'],
    ['/api/documents/jobs', 'get'],
    ['/api/conversations', 'get'],
    ['/api/settings', 'get'],
    ['/api/playground/retrieve', 'post'],
  ]

  it.each(protectedRoutes)('%s %s needs an admin token', async (path, method) => {
    await request(testApp())[method](path).expect(401)
  })
})
