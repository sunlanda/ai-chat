export type Locale = 'zh-CN' | 'en-US'

export type ChatRole = 'user' | 'assistant'

export interface HistoryTurn {
  role: ChatRole
  content: string
}

/** ------------------------------------------------------------------ tenant */

export interface Tenant {
  id: string
  name: string
  slug: string
  publicKey: string
  secretKey: string
  status: 'active' | 'suspended'
  createdAt: string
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

export interface AdminUser {
  id: string
  tenantId: string
  email: string
  name: string
  role: 'owner' | 'editor' | 'viewer'
  createdAt: string
}

/** ---------------------------------------------------------------- documents */

export type DocumentStatus =
  | 'queued'
  | 'extracting'
  | 'chunking'
  | 'summarizing'
  | 'embedding'
  | 'ready'
  | 'failed'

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

export interface Chunk {
  id: string
  tenantId: string
  documentId: string
  chapterIndex: number
  chunkIndex: number
  heading: string | null
  content: string
  tokens: number
}

/** --------------------------------------------------------------------- rag */

export interface Citation {
  index: number
  documentId: string
  documentTitle: string
  chapterTitle: string | null
  snippet: string
  score: number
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

/** ------------------------------------------------------------- conversations */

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
  role: ChatRole
  content: string
  citations: Citation[]
  createdAt: string
}

/** ---------------------------------------------------------------- chat / sse */

export interface ChatPayload {
  message: string
  images: string[]
  locale: Locale
  history: HistoryTurn[]
  conversationId?: string
  sessionId?: string
}

export interface SseMetaPayload {
  messageId: string
  conversationId: string
  createdAt: string
  locale: Locale
  provider: 'llm' | 'extractive'
}

export interface SseDeltaPayload {
  text: string
}

export interface SseCitationsPayload {
  items: Citation[]
}

export interface SseImagePayload {
  url: string
  alt: string
  width?: number
  height?: number
}

export interface SseErrorPayload {
  code: string
  message: string
}

export interface SseDonePayload {
  messageId: string
  finishReason: 'stop' | 'aborted' | 'error'
}

/** ------------------------------------------------------------------- ingest */

export interface TextBlock {
  type: 'heading' | 'paragraph'
  text: string
  level?: number
  page?: number
}

export interface IngestionProgress {
  status: DocumentStatus
  progress: number
  message?: string
}

export interface IngestResult {
  documentId: string
  chunkCount: number
  category: string
  chapters: ChapterSummary[]
  summary: string
  language: Locale
  pageCount: number
  charCount: number
}

/** -------------------------------------------------------------------- auth */

export interface AuthContext {
  userId: string
  tenantId: string
  role: AdminUser['role']
}
