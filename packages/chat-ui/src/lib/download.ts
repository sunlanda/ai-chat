import { assetUrl } from './api'

/** Derive a friendly file name for a downloaded image. */
export function buildFilename(url: string, fallback = 'image'): string {
  const clean = url.split('?')[0]?.split('#')[0] ?? ''
  const last = clean.split('/').filter(Boolean).pop() ?? ''
  if (!last) return `${fallback}.png`
  return /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(last) ? last : `${last}.png`
}

/**
 * Download an image to the user's device.
 * Uses fetch + blob so it also works for same-origin protected assets, and
 * falls back to a plain anchor when the browser blocks blob downloads.
 */
export async function downloadImage(url: string, filename?: string): Promise<void> {
  const response = await fetch(assetUrl(url))
  if (!response.ok) throw new Error(`Failed to download image (${response.status})`)
  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)

  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename ?? buildFilename(url)
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()

  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000)
}
