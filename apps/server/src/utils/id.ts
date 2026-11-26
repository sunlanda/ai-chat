import crypto from 'node:crypto'

/** URL-safe short id, prefixed so log lines stay readable: `doc_9fA...`. */
export const newId = (prefix: string): string => `${prefix}_${crypto.randomBytes(9).toString('base64url')}`

/** Qdrant point ids must be UUIDs (or unsigned ints). */
export const newUuid = (): string => crypto.randomUUID()

/** Tenant facing keys: `pk_live_<hex>` is public (embedded in the page), `sk_live_<hex>` is secret. */
export const newApiKey = (prefix: 'pk' | 'sk'): string =>
  `${prefix}_live_${crypto.randomBytes(18).toString('hex')}`

export const nowIso = (): string => new Date().toISOString()

export const slugify = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 48) || 'tenant'
