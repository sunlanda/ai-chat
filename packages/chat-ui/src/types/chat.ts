export type Locale = 'zh-CN' | 'en-US'

export type ChatRole = 'user' | 'assistant'

export type MessageStatus = 'streaming' | 'done' | 'stopped' | 'error'

export interface TextPart {
  type: 'text'
  text: string
}

export interface ImagePart {
  type: 'image'
  url: string
  alt?: string
  width?: number
  height?: number
}

export type MessagePart = TextPart | ImagePart

/** A retrieved knowledge passage backing an answer. */
export interface ChatCitation {
  index: number
  documentId: string
  documentTitle: string
  chapterTitle: string | null
  snippet: string
  score: number
}

export interface ChatMessage {
  id: string
  role: ChatRole
  parts: MessagePart[]
  citations?: ChatCitation[]
  createdAt: number
  status: MessageStatus
  /** Greetings render from config so they always follow the active locale. */
  kind?: 'greeting'
}

export interface ChatRequestPayload {
  message: string
  images: string[]
  locale: Locale
  history: Array<{ role: ChatRole; content: string }>
  sessionId?: string
  conversationId?: string
}

export type ChatStreamEvent =
  | { type: 'meta'; messageId: string; conversationId: string; provider: 'llm' | 'extractive' }
  | { type: 'citations'; items: ChatCitation[] }
  | { type: 'delta'; text: string }
  | { type: 'image'; url: string; alt?: string; width?: number; height?: number }
  | { type: 'error'; code: string; message: string }
  | { type: 'done'; finishReason: 'stop' | 'aborted' | 'error' }

/** Local attachment state used by the composer before a message is sent. */
export interface Attachment {
  id: string
  preview: string
  url?: string
  status: 'uploading' | 'ready' | 'error'
  error?: string
}
