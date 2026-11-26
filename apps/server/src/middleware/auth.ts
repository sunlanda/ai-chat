import type { NextFunction, Request, Response } from 'express'
import { config } from '../config.js'
import { verifyToken } from '../services/authService.js'
import { findTenantByPublicKey, findTenantBySecretKey } from '../db/repo/tenants.js'

const unauthorized = (res: Response, code: string, message: string): void => {
  res.status(401).json({ error: { code, message } })
}

const bearer = (req: Request): string | null => {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) return null
  const token = header.slice(7).trim()
  return token.length > 0 ? token : null
}

/** Console endpoints: requires a valid admin session token. */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = bearer(req)
  if (!token) {
    unauthorized(res, 'UNAUTHORIZED', 'Missing bearer token.')
    return
  }
  const payload = verifyToken(token)
  if (!payload) {
    unauthorized(res, 'INVALID_TOKEN', 'Session expired, please sign in again.')
    return
  }
  req.auth = { userId: payload.userId, tenantId: payload.tenantId, role: payload.role }
  next()
}

const headerOrQuery = (req: Request, header: string, query: string): string | null => {
  const fromHeader = req.headers[header]
  if (typeof fromHeader === 'string' && fromHeader.trim()) return fromHeader.trim()
  const fromQuery = req.query[query]
  if (typeof fromQuery === 'string' && fromQuery.trim()) return fromQuery.trim()
  return null
}

/** Widget endpoints: the public key shipped inside the embed snippet. */
export function requireTenantKey(req: Request, res: Response, next: NextFunction): void {
  const key = headerOrQuery(req, 'x-tenant-key', 'key')
  if (!key) {
    unauthorized(res, 'TENANT_KEY_REQUIRED', 'Provide your public key as `X-Tenant-Key` or `?key=`.')
    return
  }
  const tenant = findTenantByPublicKey(key)
  if (!tenant) {
    unauthorized(res, 'TENANT_NOT_FOUND', 'Unknown or disabled tenant key.')
    return
  }
  req.tenant = tenant
  next()
}

/** Server-to-server API: the secret key must never reach a browser. */
export function requireSecretKey(req: Request, res: Response, next: NextFunction): void {
  const key = headerOrQuery(req, 'x-secret-key', 'secret')
  if (!key) {
    unauthorized(res, 'SECRET_KEY_REQUIRED', 'Provide your secret key as `X-Secret-Key`.')
    return
  }
  const tenant = findTenantBySecretKey(key)
  if (!tenant) {
    unauthorized(res, 'TENANT_NOT_FOUND', 'Unknown or disabled secret key.')
    return
  }
  req.tenant = tenant
  next()
}

/** Also accepts an admin session so the playground can call the same handler. */
export function requireTenant(req: Request, res: Response, next: NextFunction): void {
  if (req.tenant) {
    next()
    return
  }
  const token = bearer(req)
  if (token) {
    const payload = verifyToken(token)
    if (payload) {
      req.auth = { userId: payload.userId, tenantId: payload.tenantId, role: payload.role }
      next()
      return
    }
  }
  if (req.tenant) return
  unauthorized(res, 'UNAUTHORIZED', 'Authentication required.')
}

/** Simple fixed-window limiter; fine for a single-node deployment. */
export function rateLimit(options: { windowMs?: number; max?: number } = {}) {
  const windowMs = options.windowMs ?? 60_000
  const max = options.max ?? config.chat.rateLimitPerMinute
  const hits = new Map<string, { count: number; resetAt: number }>()

  return (req: Request, res: Response, next: NextFunction): void => {
    if (config.isTest) {
      next()
      return
    }
    const identity = `${req.tenant?.id ?? 'anon'}:${req.ip ?? 'unknown'}`
    const now = Date.now()
    const entry = hits.get(identity)

    if (!entry || entry.resetAt < now) {
      hits.set(identity, { count: 1, resetAt: now + windowMs })
      next()
      return
    }
    if (entry.count >= max) {
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Too many requests, please slow down.' },
      })
      return
    }
    entry.count += 1
    next()
  }
}
