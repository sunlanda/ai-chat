export interface SseEvent {
  event: string
  data: string
  id?: string
}

export interface SseParser {
  /** Feed a decoded chunk, returns every event completed by that chunk. */
  feed(chunk: string): SseEvent[]
  /** Flush a trailing event that was not terminated by a blank line. */
  flush(): SseEvent[]
}

/**
 * Incremental `text/event-stream` parser (WHATWG EventSource algorithm, reduced
 * to the parts a fetch-based client needs).
 *
 * Why not EventSource? EventSource can only issue GET requests without headers
 * or a body. Chat turns need a JSON body (history, images, locale) and
 * cancellation, so we read the stream with `fetch` + `ReadableStream` and parse
 * it ourselves. This keeps the exact same wire format, so any SSE server works.
 */
export function createSseParser(): SseParser {
  let buffer = ''
  let pending: SseEvent[] = []

  const parseBlock = (block: string): void => {
    let event = 'message'
    const data: string[] = []
    let id: string | undefined

    for (const rawLine of block.split('\n')) {
      if (!rawLine || rawLine.startsWith(':')) continue // comment / heartbeat

      const separator = rawLine.indexOf(':')
      const field = separator === -1 ? rawLine : rawLine.slice(0, separator)
      let value = separator === -1 ? '' : rawLine.slice(separator + 1)
      if (value.startsWith(' ')) value = value.slice(1)

      if (field === 'event') event = value
      else if (field === 'data') data.push(value)
      else if (field === 'id') id = value
      // `retry` is irrelevant for a fetch-based client.
    }

    if (data.length > 0) {
      pending.push(id === undefined ? { event, data: data.join('\n') } : { event, data: data.join('\n'), id })
    }
  }

  return {
    feed(chunk: string): SseEvent[] {
      buffer += chunk
      // Normalise CRLF in one pass. A trailing "\r" simply stays in the buffer
      // and is completed by the next chunk, so split CRLF pairs still work.
      buffer = buffer.replace(/\r\n/g, '\n')

      pending = []
      const blocks = buffer.split('\n\n')
      buffer = blocks.pop() ?? ''
      for (const block of blocks) parseBlock(block)
      return pending
    },

    flush(): SseEvent[] {
      const rest = buffer.replace(/\r/g, '')
      buffer = ''
      pending = []
      if (rest.trim().length > 0) parseBlock(rest)
      return pending
    },
  }
}
