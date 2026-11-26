import { getDb, jsonParse } from '../index.js'
import type { ChatRole, Citation, Conversation, Locale, StoredMessage } from '../../types.js'

interface ConversationRow {
  id: string
  tenant_id: string
  session_id: string
  channel: string
  locale: string
  message_count: number
  created_at: string
  updated_at: string
}

interface MessageRow {
  id: string
  conversation_id: string
  tenant_id: string
  role: string
  content: string
  citations: string
  created_at: string
}

const mapConversation = (row: ConversationRow): Conversation => ({
  id: row.id,
  tenantId: row.tenant_id,
  sessionId: row.session_id,
  channel: row.channel,
  locale: row.locale === 'en-US' ? 'en-US' : 'zh-CN',
  messageCount: row.message_count,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapMessage = (row: MessageRow): StoredMessage => ({
  id: row.id,
  conversationId: row.conversation_id,
  tenantId: row.tenant_id,
  role: row.role === 'assistant' ? 'assistant' : 'user',
  content: row.content,
  citations: jsonParse<Citation[]>(row.citations, []),
  createdAt: row.created_at,
})

export function createConversation(input: {
  id: string
  tenantId: string
  sessionId: string
  locale: Locale
  channel?: string
  createdAt: string
}): Conversation {
  getDb()
    .prepare(
      `INSERT INTO conversations (id, tenant_id, session_id, channel, locale, message_count, created_at, updated_at)
       VALUES (@id, @tenantId, @sessionId, @channel, @locale, 0, @createdAt, @createdAt)`,
    )
    .run({ channel: 'widget', ...input })
  return getConversation(input.tenantId, input.id)!
}

export function getConversation(tenantId: string, id: string): Conversation | null {
  const row = getDb()
    .prepare('SELECT * FROM conversations WHERE id = ? AND tenant_id = ?')
    .get(id, tenantId) as ConversationRow | undefined
  return row ? mapConversation(row) : null
}

export function findLatestConversationBySession(tenantId: string, sessionId: string): Conversation | null {
  const row = getDb()
    .prepare(
      `SELECT * FROM conversations WHERE tenant_id = ? AND session_id = ?
       ORDER BY updated_at DESC LIMIT 1`,
    )
    .get(tenantId, sessionId) as ConversationRow | undefined
  return row ? mapConversation(row) : null
}

export function appendMessage(input: {
  id: string
  conversationId: string
  tenantId: string
  role: ChatRole
  content: string
  citations?: Citation[]
  createdAt: string
}): StoredMessage {
  getDb()
    .prepare(
      `INSERT INTO messages (id, conversation_id, tenant_id, role, content, citations, created_at)
       VALUES (@id, @conversationId, @tenantId, @role, @content, @citations, @createdAt)`,
    )
    .run({
      id: input.id,
      conversationId: input.conversationId,
      tenantId: input.tenantId,
      role: input.role,
      content: input.content,
      citations: JSON.stringify(input.citations ?? []),
      createdAt: input.createdAt,
    })

  getDb()
    .prepare(
      `UPDATE conversations SET message_count = message_count + 1, updated_at = ? WHERE id = ? AND tenant_id = ?`,
    )
    .run(input.createdAt, input.conversationId, input.tenantId)

  return {
    id: input.id,
    conversationId: input.conversationId,
    tenantId: input.tenantId,
    role: input.role,
    content: input.content,
    citations: input.citations ?? [],
    createdAt: input.createdAt,
  }
}

export function listMessages(tenantId: string, conversationId: string, limit = 200): StoredMessage[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM messages WHERE conversation_id = ? AND tenant_id = ?
       ORDER BY created_at ASC, rowid ASC LIMIT ?`,
    )
    .all(conversationId, tenantId, limit) as MessageRow[]
  return rows.map(mapMessage)
}

export function listConversations(
  tenantId: string,
  options: { limit?: number; offset?: number } = {},
): { items: Conversation[]; total: number } {
  const limit = options.limit ?? 20
  const offset = options.offset ?? 0
  const rows = getDb()
    .prepare(
      `SELECT * FROM conversations WHERE tenant_id = ?
       ORDER BY updated_at DESC LIMIT ? OFFSET ?`,
    )
    .all(tenantId, limit, offset) as ConversationRow[]
  const total = (
    getDb().prepare('SELECT COUNT(*) AS total FROM conversations WHERE tenant_id = ?').get(tenantId) as {
      total: number
    }
  ).total
  return { items: rows.map(mapConversation), total }
}
