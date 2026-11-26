import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_UPLOAD_BYTES, uploadImage, validateImageFile } from './uploadImage'

const file = (name: string, type: string, size = 4): File =>
  new File([new Uint8Array(size)], name, { type })

describe('validateImageFile', () => {
  it('accepts supported image types', () => {
    expect(validateImageFile(file('a.png', 'image/png'))).toBe('ok')
    expect(validateImageFile(file('a.webp', 'image/webp'))).toBe('ok')
  })

  it('rejects non-image files', () => {
    expect(validateImageFile(file('notes.txt', 'text/plain'))).toBe('type')
  })

  it('rejects images above the size limit', () => {
    expect(validateImageFile(file('huge.png', 'image/png', MAX_UPLOAD_BYTES + 1))).toBe('size')
  })
})

describe('uploadImage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('posts multipart form data and returns the stored file', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
      return new Response(JSON.stringify({ file: { url: '/uploads/x.png', filename: 'x.png' } }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await uploadImage(file('x.png', 'image/png'))

    expect(result).toEqual({ url: '/uploads/x.png', filename: 'x.png' })
    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(String(url)).toContain('/api/upload')
    expect(init?.method).toBe('POST')
    expect(init?.body).toBeInstanceOf(FormData)
  })

  it('surfaces the API error message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { code: 'FILE_TOO_LARGE', message: 'too big' } }), {
            status: 413,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    )

    await expect(uploadImage(file('x.png', 'image/png'))).rejects.toThrow('too big')
  })
})
