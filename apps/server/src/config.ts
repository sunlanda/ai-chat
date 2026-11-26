import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

/** apps/server — stable whether we run from src (tsx) or dist (node). */
export const SERVER_ROOT = path.resolve(here, '..')
/** repository root, used to locate the built SPA bundles. */
export const REPO_ROOT = path.resolve(SERVER_ROOT, '..', '..')

// Load the repository `.env` before reading any variable. Node >= 20.12 ships
// `process.loadEnvFile`, so no dotenv dependency is required.
const rootEnvFile = path.join(REPO_ROOT, '.env')
if (process.env.NODE_ENV !== 'test' && fs.existsSync(rootEnvFile) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(rootEnvFile)
}

const str = (value: string | undefined, fallback: string): string => {
  const trimmed = value?.trim()
  return trimmed ? trimmed : fallback
}

const int = (value: string | undefined, fallback: number): number => {
  const parsed = Number.parseInt(value ?? '', 10)
  return Number.isFinite(parsed) ? parsed : fallback
}

const num = (value: string | undefined, fallback: number): number => {
  const parsed = Number.parseFloat(value ?? '')
  return Number.isFinite(parsed) ? parsed : fallback
}

const bool = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase())
}

const env = process.env.NODE_ENV ?? 'development'
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(SERVER_ROOT, 'data')

/** `OPENAI_API_KEY` doubles as a shortcut for both LLM and embedding keys. */
const sharedKey = process.env.OPENAI_API_KEY?.trim() ?? ''

const embeddingModel = str(process.env.EMBEDDING_MODEL, 'text-embedding-3-small')

/**
 * Known dimensions let us create the vector collection before the first call.
 * Any OpenAI-compatible provider can override this with EMBEDDING_DIM.
 */
const DEFAULT_DIMENSIONS: Record<string, number> = {
  'text-embedding-3-small': 1536,
  'text-embedding-3-large': 3072,
  'text-embedding-ada-002': 1536,
  'bge-m3': 1024,
  'bge-large-zh-v1.5': 1024,
  'nomic-embed-text': 768,
}

const embeddingDim = int(
  process.env.EMBEDDING_DIM,
  DEFAULT_DIMENSIONS[embeddingModel] ?? (process.env.EMBEDDING_API_KEY || sharedKey ? 1536 : 512),
)

export const config = {
  env,
  isProd: env === 'production',
  isTest: env === 'test',
  port: int(process.env.PORT, 8790),
  corsOrigin: str(process.env.CORS_ORIGIN, '*'),

  dataDir,
  databaseFile: process.env.DATABASE_FILE ? path.resolve(process.env.DATABASE_FILE) : path.join(dataDir, 'ai-chat.db'),

  auth: {
    secret: str(process.env.AUTH_SECRET, 'dev-only-insecure-secret-please-change-me'),
    tokenTtlHours: int(process.env.AUTH_TOKEN_TTL_HOURS, 12),
    adminEmail: str(process.env.ADMIN_EMAIL, 'admin@example.com'),
    adminPassword: str(process.env.ADMIN_PASSWORD, 'admin12345'),
    tenantName: str(process.env.TENANT_NAME, 'Aurora 智能客服'),
  },

  llm: {
    baseUrl: str(process.env.LLM_BASE_URL, str(process.env.OPENAI_BASE_URL, 'https://api.openai.com/v1')).replace(/\/+$/, ''),
    apiKey: str(process.env.LLM_API_KEY, sharedKey),
    model: str(process.env.LLM_MODEL, 'gpt-4o-mini'),
    temperature: num(process.env.LLM_TEMPERATURE, 0.3),
    maxTokens: int(process.env.LLM_MAX_TOKENS, 900),
    timeoutMs: int(process.env.LLM_TIMEOUT_MS, 60_000),
  },

  embedding: {
    // Falls back to the LLM endpoint: most OpenAI-compatible gateways expose both.
    baseUrl: str(process.env.EMBEDDING_BASE_URL, str(process.env.OPENAI_BASE_URL, 'https://api.openai.com/v1')).replace(/\/+$/, ''),
    apiKey: str(process.env.EMBEDDING_API_KEY, sharedKey),
    model: embeddingModel,
    dimension: embeddingDim,
    batchSize: int(process.env.EMBEDDING_BATCH_SIZE, 32),
  },

  vector: {
    /** `qdrant` for production, `embedded` (SQLite brute force) for zero-dep runs. */
    driver: str(process.env.VECTOR_DRIVER, process.env.QDRANT_URL ? 'qdrant' : 'embedded') as 'qdrant' | 'embedded' | 'memory',
    url: str(process.env.QDRANT_URL, 'http://localhost:6333').replace(/\/+$/, ''),
    apiKey: process.env.QDRANT_API_KEY?.trim() ?? '',
    collection: str(process.env.QDRANT_COLLECTION, 'kb_chunks'),
  },

  storage: {
    driver: str(process.env.STORAGE_DRIVER, process.env.S3_BUCKET ? 's3' : 'local') as 'local' | 's3',
    localDir: path.join(dataDir, 'files'),
    s3: {
      endpoint: process.env.S3_ENDPOINT?.trim() ?? '',
      region: str(process.env.S3_REGION, 'us-east-1'),
      bucket: str(process.env.S3_BUCKET, 'ai-chat'),
      accessKeyId: process.env.S3_ACCESS_KEY_ID?.trim() ?? '',
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY?.trim() ?? '',
      forcePathStyle: bool(process.env.S3_FORCE_PATH_STYLE, true),
    },
  },

  ingest: {
    maxFileBytes: int(process.env.MAX_KNOWLEDGE_FILE_MB, 30) * 1024 * 1024,
    maxFilesPerBatch: int(process.env.MAX_FILES_PER_BATCH, 20),
    chunkSize: int(process.env.CHUNK_SIZE, 800),
    chunkOverlap: int(process.env.CHUNK_OVERLAP, 120),
    maxChaptersForSummary: int(process.env.MAX_CHAPTERS_FOR_SUMMARY, 24),
    concurrency: int(process.env.INGEST_CONCURRENCY, 2),
  },

  rag: {
    topK: int(process.env.RAG_TOP_K, 6),
    minScore: num(process.env.RAG_MIN_SCORE, 0.12),
    maxContextChars: int(process.env.RAG_MAX_CONTEXT_CHARS, 6_000),
    maxHistory: int(process.env.RAG_MAX_HISTORY, 8),
  },

  chat: {
    /** Delay between mock streaming chunks, keeps the fallback brain feeling human. */
    mockDelayMs: int(process.env.MOCK_DELAY_MS, 14),
    maxMessageLength: 4_000,
    maxImages: 3,
    imageUploadBytes: int(process.env.MAX_UPLOAD_MB, 5) * 1024 * 1024,
    rateLimitPerMinute: int(process.env.RATE_LIMIT_PER_MINUTE, 60),
  },

  paths: {
    publicDir: path.join(SERVER_ROOT, 'public'),
    uploadDir: path.join(dataDir, 'uploads'),
    webDistDir: path.join(REPO_ROOT, 'apps', 'web', 'dist'),
    adminDistDir: path.join(REPO_ROOT, 'apps', 'admin', 'dist'),
    widgetDistDir: path.join(REPO_ROOT, 'packages', 'widget', 'dist'),
  },
} as const

export type AppConfig = typeof config

/** True when an actual LLM is configured; otherwise we degrade to extractive answers. */
export const hasLlm = (): boolean => config.llm.apiKey.length > 0
export const hasEmbeddingApi = (): boolean => config.embedding.apiKey.length > 0

export const looksLikeDefaultSecret = (): boolean =>
  config.auth.secret === 'dev-only-insecure-secret-please-change-me'
