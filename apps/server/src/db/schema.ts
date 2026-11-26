/**
 * Single source of truth for the relational schema.
 *
 * Every knowledge-related table carries `tenant_id` — that column is the only
 * isolation boundary between customers, and every repository query filters on
 * it. Anything that must not leak across tenants (documents, chunks, vectors,
 * conversations) is reachable only through those helpers.
 */
export const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS tenants (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  public_key  TEXT NOT NULL UNIQUE,
  secret_key  TEXT NOT NULL UNIQUE,
  status      TEXT NOT NULL DEFAULT 'active',
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'owner',
  created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id);

CREATE TABLE IF NOT EXISTS tenant_settings (
  tenant_id        TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  bot_name         TEXT NOT NULL,
  subtitle         TEXT NOT NULL DEFAULT '',
  greeting_zh      TEXT NOT NULL DEFAULT '',
  greeting_en      TEXT NOT NULL DEFAULT '',
  theme_color      TEXT NOT NULL DEFAULT '#4f46e5',
  quick_replies_zh TEXT NOT NULL DEFAULT '[]',
  quick_replies_en TEXT NOT NULL DEFAULT '[]',
  default_locale   TEXT NOT NULL DEFAULT 'zh-CN',
  system_prompt    TEXT,
  updated_at       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS documents (
  id          TEXT PRIMARY KEY,
  tenant_id   TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  filename    TEXT NOT NULL,
  mime        TEXT NOT NULL,
  size        INTEGER NOT NULL DEFAULT 0,
  storage_key TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'queued',
  progress    INTEGER NOT NULL DEFAULT 0,
  error       TEXT,
  category    TEXT,
  tags        TEXT NOT NULL DEFAULT '[]',
  language    TEXT,
  page_count  INTEGER NOT NULL DEFAULT 0,
  char_count  INTEGER NOT NULL DEFAULT 0,
  chunk_count INTEGER NOT NULL DEFAULT 0,
  summary     TEXT,
  chapters    TEXT NOT NULL DEFAULT '[]',
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_documents_tenant ON documents(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(tenant_id, status);

CREATE TABLE IF NOT EXISTS chunks (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT NOT NULL,
  document_id   TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chapter_index INTEGER NOT NULL DEFAULT 0,
  chunk_index   INTEGER NOT NULL DEFAULT 0,
  heading       TEXT,
  content       TEXT NOT NULL,
  tokens        INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chunks_doc ON chunks(document_id, chunk_index);

CREATE TABLE IF NOT EXISTS jobs (
  id          TEXT PRIMARY KEY,
  tenant_id   TEXT NOT NULL,
  document_id TEXT NOT NULL,
  type        TEXT NOT NULL DEFAULT 'ingest',
  status      TEXT NOT NULL DEFAULT 'queued',
  progress    INTEGER NOT NULL DEFAULT 0,
  message     TEXT,
  error       TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_jobs_doc ON jobs(document_id);

CREATE TABLE IF NOT EXISTS conversations (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT NOT NULL,
  session_id    TEXT NOT NULL,
  channel       TEXT NOT NULL DEFAULT 'widget',
  locale        TEXT NOT NULL DEFAULT 'zh-CN',
  message_count INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_conversations_tenant ON conversations(tenant_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_session ON conversations(tenant_id, session_id);

CREATE TABLE IF NOT EXISTS messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  tenant_id       TEXT NOT NULL,
  role            TEXT NOT NULL,
  content         TEXT NOT NULL,
  citations       TEXT NOT NULL DEFAULT '[]',
  created_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at);

-- Embedded vector driver: brute-force cosine over float32 blobs.
CREATE TABLE IF NOT EXISTS chunk_vectors (
  chunk_id    TEXT PRIMARY KEY,
  tenant_id   TEXT NOT NULL,
  document_id TEXT NOT NULL,
  dim         INTEGER NOT NULL,
  vector      BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_vectors_tenant ON chunk_vectors(tenant_id);
CREATE INDEX IF NOT EXISTS idx_vectors_document ON chunk_vectors(document_id);
`
