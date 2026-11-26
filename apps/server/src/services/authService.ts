import crypto from 'node:crypto'
import { config } from '../config.js'
import { findUserByEmail } from '../db/repo/tenants.js'
import type { AuthContext } from '../types.js'

const SCRYPT_KEYLEN = 64
const TOKEN_VERSION = 'v1'

/** `scrypt$<salt>$<hash>` — built-in KDF, no native bcrypt dependency. */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16)
  const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN)
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split('$')
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false
  const expected = Buffer.from(hashHex, 'hex')
  if (expected.length === 0) return false
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length)
  return crypto.timingSafeEqual(expected, actual)
}

const b64url = (input: Buffer | string): string => Buffer.from(input).toString('base64url')

const sign = (data: string): string =>
  crypto.createHmac('sha256', config.auth.secret).update(data).digest('base64url')

export interface TokenPayload extends AuthContext {
  iat: number
  exp: number
}

/**
 * Stateless admin session token: `<version>.<payload>.<hmac>`.
 * HMAC-SHA256 keeps it dependency-free and verifiable across processes.
 */
export function signToken(context: AuthContext, ttlHours = config.auth.tokenTtlHours): string {
  const now = Math.floor(Date.now() / 1000)
  const payload: TokenPayload = { ...context, iat: now, exp: now + ttlHours * 3600 }
  const body = b64url(JSON.stringify(payload))
  return `${TOKEN_VERSION}.${body}.${sign(`${TOKEN_VERSION}.${body}`)}`
}

export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.')
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) return null
  const [, body, signature] = parts
  if (!body || !signature) return null

  const expected = sign(`${TOKEN_VERSION}.${body}`)
  const given = Buffer.from(signature)
  const wanted = Buffer.from(expected)
  if (given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) return null

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload
    if (!payload?.userId || !payload.tenantId) return null
    if (payload.exp * 1000 < Date.now()) return null
    return payload
  } catch {
    return null
  }
}

export interface LoginResult {
  token: string
  user: { id: string; name: string; email: string; role: string }
  tenantId: string
}

export function login(email: string, password: string): LoginResult | null {
  const user = findUserByEmail(email.trim())
  if (!user) return null
  if (!verifyPassword(password, user.passwordHash)) return null

  const context: AuthContext = { userId: user.id, tenantId: user.tenantId, role: user.role }
  return {
    token: signToken(context),
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    tenantId: user.tenantId,
  }
}
