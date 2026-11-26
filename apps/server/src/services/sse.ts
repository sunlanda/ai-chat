import type { Request, Response } from 'express'

/**
 * A thin, testable wrapper around the SSE response lifecycle.
 *
 * Protocol notes:
 *  - Every frame is `event: <name>\ndata: <json>\n\n`
 *  - `:` prefixed lines are comments, browsers ignore them. We use them as
 *    heartbeats so proxies (nginx, cloud LBs) do not drop idle connections.
 *  - `X-Accel-Buffering: no` disables nginx buffering, which would otherwise
 *    batch up chunks and ruin the "typewriter" effect.
 */
export interface SseStream {
  readonly closed: boolean
  send(event: string, data: unknown): void
  comment(text: string): void
  close(): void
}

export interface SseOptions {
  /** Heartbeat interval in ms. Defaults to 15s. */
  heartbeatMs?: number
}

export function openSseStream(req: Request, res: Response, options: SseOptions = {}): SseStream {
  const heartbeatMs = options.heartbeatMs ?? 15_000
  let closed = false
  let heartbeat: NodeJS.Timeout | undefined

  res.status(200)
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders()
  res.write(': connected\n\n')

  const cleanup = (): void => {
    if (closed) return
    closed = true
    if (heartbeat) {
      clearInterval(heartbeat)
      heartbeat = undefined
    }
  }

  if (heartbeatMs > 0) {
    heartbeat = setInterval(() => {
      if (closed || res.writableEnded) return
      res.write(': ping\n\n')
    }, heartbeatMs)
    heartbeat.unref?.()
  }

  // Only listen on the response: `req.on('close')` fires as soon as the request
  // body has been consumed, which would close healthy streams immediately.
  res.on('close', cleanup)
  res.on('finish', cleanup)

  return {
    get closed() {
      return closed || res.writableEnded
    },
    send(event, data) {
      if (closed || res.writableEnded) return
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    },
    comment(text) {
      if (closed || res.writableEnded) return
      res.write(`: ${text}\n\n`)
    },
    close() {
      if (closed || res.writableEnded) return
      cleanup()
      res.end()
    },
  }
}
