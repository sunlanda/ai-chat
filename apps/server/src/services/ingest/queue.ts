import { config } from '../../config.js'
import { createJob, updateJob } from '../../db/repo/documents.js'
import { newId } from '../../utils/id.js'
import { logger } from '../../utils/logger.js'
import { ingestDocument } from './pipeline.js'

interface QueueItem {
  documentId: string
  tenantId: string
  jobId: string
}

/**
 * In-process FIFO with limited concurrency.
 *
 * Deliberately not a message broker: a single Node process, a SQLite row per
 * job and a hard concurrency cap are enough for the private-deployment target,
 * and keep the "one command to run" promise intact. Swap this class for BullMQ
 * if you need horizontal scaling.
 */
export class IngestQueue {
  private readonly items: QueueItem[] = []
  private active = 0
  private waiters: Array<() => void> = []

  /** Creates the job row and returns its id, so the API can report progress immediately. */
  enqueue(documentId: string, tenantId: string): string {
    const jobId = newId('job')
    createJob({ id: jobId, tenantId, documentId })
    this.items.push({ documentId, tenantId, jobId })
    this.pump()
    return jobId
  }

  /** Resolves once every queued and running job has settled (used by tests). */
  idle(): Promise<void> {
    if (this.active === 0 && this.items.length === 0) return Promise.resolve()
    return new Promise((resolve) => {
      this.waiters.push(resolve)
    })
  }

  stats(): { queued: number; active: number } {
    return { queued: this.items.length, active: this.active }
  }

  private pump(): void {
    while (this.active < config.ingest.concurrency && this.items.length > 0) {
      const item = this.items.shift()!
      this.active += 1
      void this.run(item)
    }
    this.settleIfIdle()
  }

  private async run(item: QueueItem): Promise<void> {
    updateJob(item.jobId, { status: 'running', progress: 5, message: 'started' })
    try {
      await ingestDocument(item.documentId, item.tenantId, { jobId: item.jobId })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      updateJob(item.jobId, { status: 'failed', error: message })
      logger.warn(`Ingest job ${item.jobId} failed: ${message}`)
    } finally {
      this.active -= 1
      this.pump()
    }
  }

  private settleIfIdle(): void {
    if (this.active !== 0 || this.items.length !== 0) return
    const waiters = this.waiters
    this.waiters = []
    for (const resolve of waiters) resolve()
  }
}

export const ingestQueue = new IngestQueue()
