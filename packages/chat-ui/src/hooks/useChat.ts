import { useCallback, useEffect, useRef, useState } from 'react'
import { isAbortError, streamChat } from '../lib/chatClient'
import { useI18n } from '../lib/i18n'
import type { ChatCitation, ChatMessage, ChatStreamEvent, ImagePart, MessagePart } from '../types/chat'

const createId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

const createGreeting = (): ChatMessage => ({
  id: 'greeting',
  role: 'assistant',
  parts: [],
  createdAt: Date.now(),
  status: 'done',
  kind: 'greeting',
})

const buildHistory = (messages: ChatMessage[]): Array<{ role: 'user' | 'assistant'; content: string }> =>
  messages
    .filter((message) => message.kind !== 'greeting' && message.status === 'done')
    .map((message) => ({
      role: message.role,
      content: message.parts
        .filter((part): part is Extract<MessagePart, { type: 'text' }> => part.type === 'text')
        .map((part) => part.text)
        .join('\n')
        .trim(),
    }))
    .filter((turn) => turn.content.length > 0)
    .slice(-8)

export type ChatStatus = 'idle' | 'streaming'

export interface UseChatOptions {
  sessionId?: string
}

export interface UseChatResult {
  messages: ChatMessage[]
  status: ChatStatus
  send: (text: string, images?: ImagePart[]) => Promise<void>
  stop: () => void
  reset: () => void
}

/**
 * Owns the conversation state and the streaming lifecycle.
 * One hook instance == one conversation.
 */
export function useChat(options: UseChatOptions = {}): UseChatResult {
  const { locale, t } = useI18n()
  const [messages, setMessages] = useState<ChatMessage[]>(() => [createGreeting()])
  const [status, setStatus] = useState<ChatStatus>('idle')

  const messagesRef = useRef(messages)
  const statusRef = useRef<ChatStatus>('idle')
  const abortRef = useRef<AbortController | null>(null)
  const conversationRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  useEffect(
    () => () => {
      abortRef.current?.abort()
    },
    [],
  )

  const updateMessage = useCallback((id: string, updater: (message: ChatMessage) => ChatMessage): void => {
    setMessages((previous) => previous.map((message) => (message.id === id ? updater(message) : message)))
  }, [])

  const appendDelta = useCallback(
    (id: string, text: string): void => {
      updateMessage(id, (message) => {
        const parts = [...message.parts]
        const last = parts[parts.length - 1]
        if (last && last.type === 'text') {
          parts[parts.length - 1] = { ...last, text: last.text + text }
        } else {
          parts.push({ type: 'text', text })
        }
        return { ...message, parts, status: 'streaming' }
      })
    },
    [updateMessage],
  )

  const appendImage = useCallback(
    (id: string, image: ImagePart): void => {
      updateMessage(id, (message) => ({ ...message, parts: [...message.parts, image] }))
    },
    [updateMessage],
  )

  const setCitations = useCallback(
    (id: string, citations: ChatCitation[]): void => {
      if (citations.length === 0) return
      updateMessage(id, (message) => ({ ...message, citations }))
    },
    [updateMessage],
  )

  const markError = useCallback(
    (id: string): void => {
      updateMessage(id, (message) => ({
        ...message,
        status: 'error',
        parts:
          message.parts.length > 0 ? message.parts : [{ type: 'text', text: t('message.error') }],
      }))
    },
    [t, updateMessage],
  )

  const handleEvent = useCallback(
    (assistantId: string, event: ChatStreamEvent): void => {
      switch (event.type) {
        case 'meta':
          if (event.conversationId) conversationRef.current = event.conversationId
          break
        case 'citations':
          setCitations(assistantId, event.items)
          break
        case 'delta':
          appendDelta(assistantId, event.text)
          break
        case 'image':
          appendImage(assistantId, {
            type: 'image',
            url: event.url,
            alt: event.alt,
            width: event.width,
            height: event.height,
          })
          break
        case 'error':
          markError(assistantId)
          break
        default:
          break
      }
    },
    [appendDelta, appendImage, markError, setCitations],
  )

  const send = useCallback(
    async (text: string, images: ImagePart[] = []): Promise<void> => {
      const trimmed = text.trim()
      if (statusRef.current === 'streaming') return
      if (!trimmed && images.length === 0) return

      const history = buildHistory(messagesRef.current)
      const userParts: MessagePart[] = []
      if (trimmed) userParts.push({ type: 'text', text: trimmed })
      userParts.push(...images)

      const userMessage: ChatMessage = {
        id: createId(),
        role: 'user',
        parts: userParts,
        createdAt: Date.now(),
        status: 'done',
      }
      const assistantId = createId()
      const assistantMessage: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        parts: [],
        createdAt: Date.now(),
        status: 'streaming',
      }

      setMessages((previous) => [...previous, userMessage, assistantMessage])
      setStatus('streaming')
      statusRef.current = 'streaming'

      const controller = new AbortController()
      abortRef.current = controller

      try {
        await streamChat(
          {
            message: trimmed,
            images: images.map((image) => image.url),
            locale,
            history,
            sessionId: options.sessionId,
            conversationId: conversationRef.current,
          },
          {
            signal: controller.signal,
            onEvent: (event) => handleEvent(assistantId, event),
          },
        )
      } catch (error) {
        if (isAbortError(error)) {
          updateMessage(assistantId, (message) => ({ ...message, status: 'stopped' }))
        } else {
          markError(assistantId)
        }
      } finally {
        updateMessage(assistantId, (message) =>
          message.status === 'streaming' ? { ...message, status: 'done' } : message,
        )
        setStatus('idle')
        statusRef.current = 'idle'
        abortRef.current = null
      }
    },
    [handleEvent, locale, markError, options.sessionId, updateMessage],
  )

  const stop = useCallback((): void => {
    abortRef.current?.abort()
  }, [])

  const reset = useCallback((): void => {
    abortRef.current?.abort()
    abortRef.current = null
    conversationRef.current = undefined
    setStatus('idle')
    statusRef.current = 'idle'
    setMessages([createGreeting()])
  }, [])

  return { messages, status, send, stop, reset }
}
