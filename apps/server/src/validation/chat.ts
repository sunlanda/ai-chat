import { badRequest } from '../errors.js'
import type { ChatPayload, HistoryTurn, Locale } from '../types.js'

export const MAX_MESSAGE_LENGTH = 4_000
export const MAX_IMAGES = 3
export const MAX_HISTORY = 20
export const MAX_HISTORY_LENGTH = 2_000

const LOCALES: readonly Locale[] = ['zh-CN', 'en-US']
const LOCAL_FILE = /^\/(?:uploads|files)\/[A-Za-z0-9._/-]+$/
const REMOTE_IMAGE = /^https?:\/\/\S+$/

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isValidImageRef = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 2_048 &&
  (LOCAL_FILE.test(value) || REMOTE_IMAGE.test(value))

const parseHistory = (value: unknown): HistoryTurn[] => {
  if (!Array.isArray(value)) return []

  return value
    .slice(-MAX_HISTORY)
    .filter(isRecord)
    .map((turn) => {
      const role = turn.role === 'assistant' ? 'assistant' : turn.role === 'user' ? 'user' : null
      const content = typeof turn.content === 'string' ? turn.content.slice(0, MAX_HISTORY_LENGTH) : ''
      return role && content ? { role, content } : null
    })
    .filter((turn): turn is HistoryTurn => turn !== null)
}

const optionalId = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= 128 ? value.trim() : undefined

export function parseChatPayload(body: unknown): ChatPayload {
  if (!isRecord(body)) {
    throw badRequest('INVALID_BODY', 'Request body must be a JSON object.')
  }

  if (typeof body.message !== 'string' && body.message !== undefined) {
    throw badRequest('INVALID_MESSAGE', '`message` must be a string.')
  }

  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (message.length > MAX_MESSAGE_LENGTH) {
    throw badRequest('MESSAGE_TOO_LONG', `\`message\` must be at most ${MAX_MESSAGE_LENGTH} characters.`)
  }

  if (body.images !== undefined && !Array.isArray(body.images)) {
    throw badRequest('INVALID_IMAGES', '`images` must be an array of image URLs.')
  }

  const images = (body.images as unknown[] | undefined) ?? []
  if (images.length > MAX_IMAGES) {
    throw badRequest('TOO_MANY_IMAGES', `At most ${MAX_IMAGES} images are allowed per message.`)
  }
  if (!images.every(isValidImageRef)) {
    throw badRequest('INVALID_IMAGE_URL', 'Each image must be an uploaded file path or an http(s) URL.')
  }

  const locale: Locale = LOCALES.includes(body.locale as Locale) ? (body.locale as Locale) : 'zh-CN'

  if (!message && images.length === 0) {
    throw badRequest('EMPTY_MESSAGE', 'Provide a non-empty `message` or at least one image.')
  }

  return {
    message,
    images: images as string[],
    locale,
    history: parseHistory(body.history),
    conversationId: optionalId(body.conversationId),
    sessionId: optionalId(body.sessionId),
  }
}
