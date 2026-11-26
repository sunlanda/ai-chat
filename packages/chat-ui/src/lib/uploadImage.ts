import { apiUrl, readApiError, tenantHeaders } from './api'

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']

export type UploadValidation = 'ok' | 'type' | 'size'

export function validateImageFile(file: File): UploadValidation {
  if (!ALLOWED_TYPES.includes(file.type)) return 'type'
  if (file.size > MAX_UPLOAD_BYTES) return 'size'
  return 'ok'
}

export interface UploadedImage {
  url: string
  filename: string
}

/** Upload a single image for the current tenant and return its public URL. */
export async function uploadImage(file: File): Promise<UploadedImage> {
  const form = new FormData()
  form.append('image', file, file.name || 'image.png')

  const response = await fetch(apiUrl('/api/uploads'), {
    method: 'POST',
    headers: tenantHeaders(),
    body: form,
  })
  if (!response.ok) {
    const error = await readApiError(response)
    throw new Error(error.message)
  }

  const payload = (await response.json()) as { file?: UploadedImage }
  if (!payload.file?.url) throw new Error('Upload response is missing a file URL')
  return payload.file
}
