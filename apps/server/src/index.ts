import { createApp } from './app.js'
import { config, looksLikeDefaultSecret } from './config.js'
import { getDb } from './db/index.js'
import { bootstrap, DEMO_PUBLIC_KEY } from './db/seed.js'
import { listStaleQueued } from './db/repo/documents.js'
import { ingestQueue } from './services/ingest/queue.js'
import { logger } from './utils/logger.js'

const main = async (): Promise<void> => {
  getDb()

  if (config.isProd && looksLikeDefaultSecret()) {
    logger.warn('AUTH_SECRET is still the development default — set a strong AUTH_SECRET before going live.')
  }

  const { tenant } = await bootstrap({ demo: process.env.SEED_DEMO !== 'false' })

  // Documents queued before a restart never finished; learn them now.
  for (const document of listStaleQueued()) {
    ingestQueue.enqueue(document.id, document.tenantId)
  }

  const app = createApp()
  const server = app.listen(config.port, () => {
    logger.info(`API listening on http://localhost:${config.port} (${config.env})`, {
      tenant: tenant.name,
      admin: `http://localhost:${config.port}/admin`,
      embed: `<script src="http://localhost:${config.port}/embed/chat-widget.js" data-tenant="${DEMO_PUBLIC_KEY}" defer></script>`,
    })
  })

  const shutdown = (signal: string): void => {
    logger.info(`${signal} received, closing server...`)
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(1), 5_000).unref()
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

void main().catch((error) => {
  logger.error('Failed to start server', { error: (error as Error).stack })
  process.exit(1)
})
