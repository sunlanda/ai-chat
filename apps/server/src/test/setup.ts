import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * Test environment bootstrap. Runs before any test module is imported, so
 * `config` already sees these values when it is first evaluated.
 *
 * Design goals:
 *  - zero external services (no Qdrant, no MinIO, no model API),
 *  - full isolation between runs (fresh temp data dir + in-memory SQLite),
 *  - no artificial streaming delay.
 */
process.env.NODE_ENV = 'test'
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-chat-test-'))
process.env.DATABASE_FILE = ':memory:'
process.env.AUTH_SECRET = 'test-secret-not-used-in-production'
process.env.ADMIN_EMAIL = 'admin@test.local'
process.env.ADMIN_PASSWORD = 'test-password'
process.env.TENANT_NAME = 'Test 智能客服'

// Providers: every network-bound integration is disabled on purpose.
process.env.LLM_API_KEY = ''
process.env.EMBEDDING_API_KEY = ''
process.env.OPENAI_API_KEY = ''
process.env.VECTOR_DRIVER = 'memory'
process.env.STORAGE_DRIVER = 'local'

// Keep the pipeline snappy.
process.env.MOCK_DELAY_MS = '0'
process.env.CHUNK_SIZE = '160'
process.env.CHUNK_OVERLAP = '20'
process.env.MAX_FILES_PER_BATCH = '5'
process.env.RATE_LIMIT_PER_MINUTE = '1000'
