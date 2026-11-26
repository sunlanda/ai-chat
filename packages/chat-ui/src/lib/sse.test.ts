import { describe, expect, it } from 'vitest'
import { createSseParser, type SseEvent } from './sse'

const data = (value: string): SseEvent[] => [{ event: 'message', data: value }]

describe('createSseParser', () => {
  it('parses a single named event', () => {
    const parser = createSseParser()
    expect(parser.feed('event: delta\ndata: {"text":"hi"}\n\n')).toEqual([
      { event: 'delta', data: '{"text":"hi"}' },
    ])
  })

  it('buffers events split across network chunks', () => {
    const parser = createSseParser()
    expect(parser.feed('event: del')).toEqual([])
    expect(parser.feed('ta\ndata: {"text"')).toEqual([])
    expect(parser.feed(':"你好"}\n')).toEqual([])
    expect(parser.feed('\n')).toEqual([{ event: 'delta', data: '{"text":"你好"}' }])
  })

  it('returns multiple events from a single chunk', () => {
    const parser = createSseParser()
    const events = parser.feed(
      'event: meta\ndata: {"id":1}\n\nevent: delta\ndata: {"text":"a"}\n\nevent: done\ndata: {}\n\n',
    )
    expect(events.map((event) => event.event)).toEqual(['meta', 'delta', 'done'])
  })

  it('ignores heartbeat comments', () => {
    const parser = createSseParser()
    expect(parser.feed(': connected\n\n: ping\n\n')).toEqual([])
  })

  it('handles CRLF line endings, including a split \\r\\n pair', () => {
    const parser = createSseParser()
    expect(parser.feed(': ping\r\n\r\n')).toEqual([])
    expect(parser.feed('event: delta\r\ndata: {"text":"x"}\r')).toEqual([])
    expect(parser.feed('\n\r\n')).toEqual([{ event: 'delta', data: '{"text":"x"}' }])
  })

  it('joins multi-line data fields with a newline', () => {
    const parser = createSseParser()
    expect(parser.feed('data: line1\ndata: line2\n\n')).toEqual(data('line1\nline2'))
  })

  it('keeps the id field when present', () => {
    const parser = createSseParser()
    expect(parser.feed('id: 42\nevent: delta\ndata: {}\n\n')).toEqual([{ event: 'delta', data: '{}', id: '42' }])
  })

  it('strips at most one leading space from values', () => {
    const parser = createSseParser()
    expect(parser.feed('data:  two spaces\n\n')).toEqual(data(' two spaces'))
  })

  it('flushes a trailing event that was not terminated by a blank line', () => {
    const parser = createSseParser()
    expect(parser.feed('event: done\ndata: {"finishReason":"stop"}')).toEqual([])
    expect(parser.flush()).toEqual([{ event: 'done', data: '{"finishReason":"stop"}' }])
  })

  it('drops blocks without any data field', () => {
    const parser = createSseParser()
    expect(parser.feed('event: ping\n\n')).toEqual([])
  })
})
