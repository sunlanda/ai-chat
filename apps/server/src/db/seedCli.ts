import { config } from '../config.js'
import { getDb } from './index.js'
import { bootstrap } from './seed.js'
import { ingestQueue } from '../services/ingest/queue.js'
import type { IngestResult } from '../types.js'
import { listDocuments } from './repo/documents.js'

/**
 * `npm run seed` — creates the tenant, the admin account and the demo
 * knowledge base, waits for learning to finish, then prints the credentials
 * and the embed snippet.
 */
const run = async (): Promise<void> => {
  getDb()
  const { tenant } = await bootstrap({ demo: true })
  await ingestQueue.idle()

  const documents = listDocuments({ tenantId: tenant.id, limit: 50 })
  console.table(
    documents.items.map((document) => ({
      title: document.title,
      status: document.status,
      category: document.category ?? '-',
      chapters: document.chapters.length,
      chunks: document.chunkCount,
    })),
  )

  process.stdout.write(
    [
      '',
      '— 初始化完成 / Seed complete —',
      `Console   http://localhost:${config.port}/admin`,
      `Email     ${config.auth.adminEmail}`,
      `Password  ${config.auth.adminPassword}`,
      '',
      'Embed snippet:',
      `<script src="http://localhost:${config.port}/embed/chat-widget.js" data-tenant="${tenant.publicKey}" defer></script>`,
      '',
      '',
    ].join('\n'),
  )
}

void run().catch((error) => {
  process.stderr.write(`${(error as Error).message}\n`)
  process.exit(1)
})

export type { IngestResult }
