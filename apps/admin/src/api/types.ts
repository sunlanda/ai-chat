/**
 * Shapes returned by the admin API (`/api/*`).
 *
 * These mirror `apps/server/src/types.ts`. They live here (rather than in a
 * shared package) so the console stays buildable without pulling the server's
 * Node-only dependencies into a browser bundle.
 */

export type Locale = 'zh-CN' | 'en-US'

export type DocumentStatus =
  | 'queued'
  | 'extracting'
  | 'chunking'
  | 'summarizing'
  | 'embedding'
  | 'ready'
  | 'failed'

export type AdminRole = 'owner' | 'editor' | 'viewer'

export interface TenantSummary {
  id: string
  name: string
  slug: string
  publicKey: string
  secretKey?: string
  status?: 'active' | 'suspended'
  createdAt?: string
}

export interface AdminUser {
  id: string
  name: string
  email: string
  role: AdminRole
}

export interface TenantSettings {
  tenantId: string
  botName: string
  subtitle: string
  greeting: Record<Locale, string>
  themeColor: string
  quickReplies: Record<Locale, string[]>
  defaultLocale: Locale
  systemPrompt: string | null
}

export interface TenantStats {
  documents: number
  ready: number
  processing: number
  failed: number
  chunks: number
  conversations: number
  messages: number
}

export interface ChapterSummary {
  index: number
  title: string
  level: number
  summary: string
  charCount: number
}

export interface KnowledgeDocument {
  id: string
  tenantId: string
  title: string
  filename: string
  mime: string
  size: number
  storageKey: string
  status: DocumentStatus
  progress: number
  error: string | null
  category: string | null
  tags: string[]
  language: Locale | null
  pageCount: number
  charCount: number
  chunkCount: number
  summary: string | null
  chapters: ChapterSummary[]
  createdAt: string
  updatedAt: string
}

export interface DocumentChunk {
  id: string
  tenantId: string
  documentId: string
  chapterIndex: number
  chunkIndex: number
  heading: string | null
  content: string
  tokens: number
}

export interface IngestJob {
  id: string
  tenant_id: string
  document_id: string
  type: string
  status: string
  progress: number
  message: string | null
  error: string | null
  created_at: string
  updated_at: string
}

export interface RetrievedChunk {
  chunkId: string
  documentId: string
  documentTitle: string
  chapterTitle: string | null
  chapterIndex: number
  content: string
  score: number
}

export interface Citation {
  index: number
  documentId: string
  documentTitle: string
  chapterTitle: string | null
  snippet: string
  score: number
}

export interface Conversation {
  id: string
  tenantId: string
  sessionId: string
  channel: string
  locale: Locale
  messageCount: number
  createdAt: string
  updatedAt: string
}

export interface StoredMessage {
  id: string
  conversationId: string
  tenantId: string
  role: 'user' | 'assistant'
  content: string
  citations: Citation[]
  createdAt: string
}

export interface Paged<T> {
  items: T[]
  total: number
  page?: number
  pageSize?: number
}

export interface LoginResponse {
  token: string
  user: AdminUser
  tenant: TenantSummary
}

export interface MeResponse {
  user: AdminUser
  tenant: TenantSummary
  settings: TenantSettings
  stats: TenantStats
}

export interface SettingsResponse {
  tenant: TenantSummary & { secretKey: string }
  settings: TenantSettings
  stats: TenantStats
  embed: {
    scriptUrl: string
    apiBase: string
    snippet: string
  }
}

export interface SettingsPatch {
  botName?: string
  subtitle?: string
  themeColor?: string
  defaultLocale?: Locale
  systemPrompt?: string | null
  greeting?: Partial<Record<Locale, string>>
  quickReplies?: Partial<Record<Locale, string[]>>
}

export interface DocumentDetail {
  document: KnowledgeDocument
  previewChunks: DocumentChunk[]
  jobs: IngestJob[]
}

export interface ConversationDetail {
  conversation: Conversation
  messages: StoredMessage[]
}
