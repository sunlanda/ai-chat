import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildFilename, downloadImage } from './download'

describe('buildFilename', () => {
  it('keeps an existing extension', () => {
    expect(buildFilename('/uploads/abc-123.webp')).toBe('abc-123.webp')
  })

  it('ignores query strings and fragments', () => {
    expect(buildFilename('https://cdn.example.com/a/b/photo.jpg?w=100#x')).toBe('photo.jpg')
  })

  it('appends .png when the name has no extension', () => {
    expect(buildFilename('/samples/aurora')).toBe('aurora.png')
  })

  it('falls back when the url has no path segments', () => {
    expect(buildFilename('/')).toBe('image.png')
  })
})

describe('downloadImage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('fetches the image as a blob and clicks a download link', async () => {
    const fetchMock = vi.fn(
      async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }),
    )
    vi.stubGlobal('fetch', fetchMock)

    let downloadedName = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloadedName = this.download
      expect(this.href).toContain('blob:')
    })

    await downloadImage('/samples/aurora-headphones.png')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(downloadedName).toBe('aurora-headphones.png')
  })

  it('throws when the server responds with an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('nope', { status: 404 })),
    )

    await expect(downloadImage('/uploads/missing.png')).rejects.toThrow(/404/)
  })
})
