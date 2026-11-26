import { getDb, jsonParse } from '../index.js'
import type { AdminUser, Locale, Tenant, TenantSettings } from '../../types.js'

interface TenantRow {
  id: string
  name: string
  slug: string
  public_key: string
  secret_key: string
  status: string
  created_at: string
}

interface UserRow {
  id: string
  tenant_id: string
  email: string
  password_hash: string
  name: string
  role: string
  created_at: string
}

interface SettingsRow {
  tenant_id: string
  bot_name: string
  subtitle: string
  greeting_zh: string
  greeting_en: string
  theme_color: string
  quick_replies_zh: string
  quick_replies_en: string
  default_locale: string
  system_prompt: string | null
}

const mapTenant = (row: TenantRow): Tenant => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  publicKey: row.public_key,
  secretKey: row.secret_key,
  status: row.status === 'suspended' ? 'suspended' : 'active',
  createdAt: row.created_at,
})

const mapUser = (row: UserRow): AdminUser => ({
  id: row.id,
  tenantId: row.tenant_id,
  email: row.email,
  name: row.name,
  role: (row.role as AdminUser['role']) ?? 'owner',
  createdAt: row.created_at,
})

const DEFAULT_GREETING: Record<Locale, string> = {
  'zh-CN':
    '你好呀 👋 我是你的专属客服助手，已经学习过本公司的产品手册与常见问题。\n\n产品参数、价格政策、售后流程都可以直接问我，我会附上原文出处。',
  'en-US':
    "Hi there 👋 I'm your support assistant. I've been trained on this company's product manuals and FAQs.\n\nAsk me about specs, pricing or after-sales steps — I'll cite the source document.",
}

const DEFAULT_QUICK_REPLIES: Record<Locale, string[]> = {
  'zh-CN': ['产品参数', '价格与优惠', '售后流程', '怎么联系人工？'],
  'en-US': ['Product specs', 'Pricing', 'After-sales process', 'Talk to a human'],
}

export function findTenantById(id: string): Tenant | null {
  const row = getDb().prepare('SELECT * FROM tenants WHERE id = ?').get(id) as TenantRow | undefined
  return row ? mapTenant(row) : null
}

export function findTenantByPublicKey(publicKey: string): Tenant | null {
  const row = getDb()
    .prepare('SELECT * FROM tenants WHERE public_key = ? AND status = ?')
    .get(publicKey, 'active') as TenantRow | undefined
  return row ? mapTenant(row) : null
}

export function findTenantBySecretKey(secretKey: string): Tenant | null {
  const row = getDb()
    .prepare('SELECT * FROM tenants WHERE secret_key = ? AND status = ?')
    .get(secretKey, 'active') as TenantRow | undefined
  return row ? mapTenant(row) : null
}

export function listTenants(): Tenant[] {
  const rows = getDb().prepare('SELECT * FROM tenants ORDER BY created_at ASC').all() as TenantRow[]
  return rows.map(mapTenant)
}

export function createTenant(input: {
  id: string
  name: string
  slug: string
  publicKey: string
  secretKey: string
  createdAt: string
}): Tenant {
  getDb()
    .prepare(
      `INSERT INTO tenants (id, name, slug, public_key, secret_key, status, created_at)
       VALUES (@id, @name, @slug, @publicKey, @secretKey, 'active', @createdAt)`,
    )
    .run(input)
  ensureSettings(input.id, input.name)
  return findTenantById(input.id)!
}

export function updateTenantKeys(id: string, publicKey: string, secretKey: string): Tenant | null {
  getDb().prepare('UPDATE tenants SET public_key = ?, secret_key = ? WHERE id = ?').run(publicKey, secretKey, id)
  return findTenantById(id)
}

/** ------------------------------------------------------------------- users */

export function findUserByEmail(email: string): (AdminUser & { passwordHash: string }) | null {
  const row = getDb().prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined
  if (!row) return null
  return { ...mapUser(row), passwordHash: row.password_hash }
}

export function findUserById(id: string): AdminUser | null {
  const row = getDb().prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined
  return row ? mapUser(row) : null
}

export function createUser(input: {
  id: string
  tenantId: string
  email: string
  passwordHash: string
  name: string
  role?: AdminUser['role']
  createdAt: string
}): AdminUser {
  getDb()
    .prepare(
      `INSERT INTO users (id, tenant_id, email, password_hash, name, role, created_at)
       VALUES (@id, @tenantId, @email, @passwordHash, @name, @role, @createdAt)`,
    )
    .run({ role: 'owner', ...input })
  return findUserById(input.id)!
}

export function updateUserPassword(id: string, passwordHash: string): void {
  getDb().prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, id)
}

export function countUsers(): number {
  const row = getDb().prepare('SELECT COUNT(*) AS total FROM users').get() as { total: number }
  return row.total
}

/** ---------------------------------------------------------------- settings */

const mapSettings = (row: SettingsRow): TenantSettings => ({
  tenantId: row.tenant_id,
  botName: row.bot_name,
  subtitle: row.subtitle,
  greeting: {
    'zh-CN': row.greeting_zh || DEFAULT_GREETING['zh-CN'],
    'en-US': row.greeting_en || DEFAULT_GREETING['en-US'],
  },
  themeColor: row.theme_color,
  quickReplies: {
    'zh-CN': jsonParse<string[]>(row.quick_replies_zh, DEFAULT_QUICK_REPLIES['zh-CN']),
    'en-US': jsonParse<string[]>(row.quick_replies_en, DEFAULT_QUICK_REPLIES['en-US']),
  },
  defaultLocale: row.default_locale === 'en-US' ? 'en-US' : 'zh-CN',
  systemPrompt: row.system_prompt,
})

export function ensureSettings(tenantId: string, tenantName: string): TenantSettings {
  const existing = getDb().prepare('SELECT * FROM tenant_settings WHERE tenant_id = ?').get(tenantId) as
    | SettingsRow
    | undefined
  if (existing) return mapSettings(existing)

  getDb()
    .prepare(
      `INSERT INTO tenant_settings
        (tenant_id, bot_name, subtitle, greeting_zh, greeting_en, theme_color,
         quick_replies_zh, quick_replies_en, default_locale, system_prompt, updated_at)
       VALUES (@tenantId, @botName, @subtitle, @greetingZh, @greetingEn, '#4f46e5',
         @quickZh, @quickEn, 'zh-CN', NULL, @updatedAt)`,
    )
    .run({
      tenantId,
      botName: tenantName,
      subtitle: '',
      greetingZh: DEFAULT_GREETING['zh-CN'],
      greetingEn: DEFAULT_GREETING['en-US'],
      quickZh: JSON.stringify(DEFAULT_QUICK_REPLIES['zh-CN']),
      quickEn: JSON.stringify(DEFAULT_QUICK_REPLIES['en-US']),
      updatedAt: new Date().toISOString(),
    })

  return getSettings(tenantId, tenantName)
}

export function getSettings(tenantId: string, tenantName = 'AI 客服'): TenantSettings {
  const row = getDb().prepare('SELECT * FROM tenant_settings WHERE tenant_id = ?').get(tenantId) as
    | SettingsRow
    | undefined
  if (!row) return ensureSettings(tenantId, tenantName)
  return mapSettings(row)
}

export interface SettingsPatch {
  botName?: string
  subtitle?: string
  greeting?: Partial<Record<Locale, string>>
  themeColor?: string
  quickReplies?: Partial<Record<Locale, string[]>>
  defaultLocale?: Locale
  systemPrompt?: string | null
}

export function updateSettings(tenantId: string, patch: SettingsPatch): TenantSettings {
  const current = getSettings(tenantId)
  const next: TenantSettings = {
    ...current,
    botName: patch.botName ?? current.botName,
    subtitle: patch.subtitle ?? current.subtitle,
    greeting: { ...current.greeting, ...patch.greeting },
    themeColor: patch.themeColor ?? current.themeColor,
    quickReplies: { ...current.quickReplies, ...patch.quickReplies },
    defaultLocale: patch.defaultLocale ?? current.defaultLocale,
    systemPrompt: patch.systemPrompt === undefined ? current.systemPrompt : patch.systemPrompt,
  }

  getDb()
    .prepare(
      `UPDATE tenant_settings SET
        bot_name = @botName, subtitle = @subtitle, greeting_zh = @greetingZh, greeting_en = @greetingEn,
        theme_color = @themeColor, quick_replies_zh = @quickZh, quick_replies_en = @quickEn,
        default_locale = @defaultLocale, system_prompt = @systemPrompt, updated_at = @updatedAt
       WHERE tenant_id = @tenantId`,
    )
    .run({
      tenantId,
      botName: next.botName,
      subtitle: next.subtitle,
      greetingZh: next.greeting['zh-CN'],
      greetingEn: next.greeting['en-US'],
      themeColor: next.themeColor,
      quickZh: JSON.stringify(next.quickReplies['zh-CN']),
      quickEn: JSON.stringify(next.quickReplies['en-US']),
      defaultLocale: next.defaultLocale,
      systemPrompt: next.systemPrompt,
      updatedAt: new Date().toISOString(),
    })

  return getSettings(tenantId)
}

export { DEFAULT_GREETING, DEFAULT_QUICK_REPLIES }
