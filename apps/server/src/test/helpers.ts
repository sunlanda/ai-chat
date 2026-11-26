import type { Express } from 'express'

import { createApp } from '../app.js'
import { config } from '../config.js'
import { bootstrap, DEMO_PUBLIC_KEY } from '../db/seed.js'
import { createTenant, createUser } from '../db/repo/tenants.js'
import { hashPassword, login } from '../services/authService.js'
import { ingestQueue } from '../services/ingest/queue.js'
import type { Tenant } from '../types.js'
import { newApiKey, newId, nowIso } from '../utils/id.js'

/** A fresh Express app; tests never share server state beyond the DB singleton. */
export const testApp = (): Express => createApp()

export interface Workspace {
  tenant: Tenant
  token: string
}

/**
 * Bootstraps the default tenant + admin and waits until the demo documents have
 * been fully learned, so retrieval tests can query immediately.
 */
export async function seedWorkspace(options: { demo?: boolean } = {}): Promise<Workspace> {
  const { tenant } = await bootstrap({ demo: options.demo ?? true })
  await ingestQueue.idle()

  const result = login(config.auth.adminEmail, config.auth.adminPassword)
  if (!result) throw new Error('seeded admin cannot log in — check the test env variables')

  return { tenant, token: result.token }
}

/** Creates an extra tenant with its own keys/admin, used for isolation tests. */
export async function createSecondWorkspace(slug = 'acme'): Promise<Workspace> {
  const tenant = createTenant({
    id: newId('tenant'),
    name: `Tenant ${slug}`,
    slug,
    publicKey: newApiKey('pk'),
    secretKey: newApiKey('sk'),
    createdAt: nowIso(),
  })

  createUser({
    id: newId('user'),
    tenantId: tenant.id,
    email: `${slug}@test.local`,
    passwordHash: hashPassword('secret-password'),
    name: slug,
    role: 'owner',
    createdAt: nowIso(),
  })

  const result = login(`${slug}@test.local`, 'secret-password')
  if (!result) throw new Error('second tenant admin cannot log in')

  return { tenant, token: result.token }
}

export const authHeader = (token: string): Record<string, string> => ({ Authorization: `Bearer ${token}` })

export const tenantHeaders = (tenant: Tenant): Record<string, string> => ({ 'X-Tenant-Key': tenant.publicKey })

export const DEMO_KEY = DEMO_PUBLIC_KEY

/** Polls a predicate until it is true (learning runs asynchronously). */
export async function waitFor(
  predicate: () => boolean | Promise<boolean>,
  { timeout = 8_000, interval = 40 } = {},
): Promise<void> {
  const deadline = Date.now() + timeout
  for (;;) {
    if (await predicate()) return
    if (Date.now() > deadline) throw new Error('waitFor timed out')
    await new Promise((resolve) => setTimeout(resolve, interval))
  }
}
