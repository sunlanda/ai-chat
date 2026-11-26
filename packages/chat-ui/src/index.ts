/**
 * @ai-chat/chat-ui — public surface.
 *
 * Everything an integrator needs to mount the widget, talk to the SSE API or
 * build a bespoke UI on top of the same primitives.
 */

export { ChatWidget, type ChatWidgetProps } from './components/chat/ChatWidget'
export { ChatHeader } from './components/chat/ChatHeader'
export { ChatLauncher } from './components/chat/ChatLauncher'
export { Citations } from './components/chat/Citations'
export { Composer } from './components/chat/Composer'
export { ImageLightbox } from './components/chat/ImageLightbox'
export { MessageBubble } from './components/chat/MessageBubble'
export { MessageList } from './components/chat/MessageList'
export { QuickReplies } from './components/chat/QuickReplies'
export { RichText } from './components/chat/RichText'
export { LanguageSwitch } from './components/chat/LanguageSwitch'

export * from './components/ui/Icons'

export { useChat, type ChatStatus, type UseChatResult } from './hooks/useChat'
export { useAutoScroll } from './hooks/useAutoScroll'

export {
  buildLocalConfig,
  resolveChatConfig,
  themeVariables,
  DEFAULT_THEME_COLOR,
  type ChatConfig,
  type ChatPosition,
  type ResolvedChatConfig,
} from './lib/config'
export { ChatConfigProvider, useChatConfig } from './lib/chatContext'

export {
  I18nProvider,
  SUPPORTED_LOCALES,
  translate,
  useI18n,
  useOptionalI18n,
  detectLocale,
  type LocaleMessages,
  type MessageKey,
  type Translate,
} from './lib/i18n'

export { configureChat, getChatRuntime, apiUrl, assetUrl, type ChatRuntime } from './lib/api'
export { ChatRequestError, isAbortError, streamChat, type StreamChatOptions } from './lib/chatClient'
export { createSseParser, type SseEvent } from './lib/sse'
export { uploadImage, validateImageFile, MAX_UPLOAD_BYTES } from './lib/uploadImage'
export { downloadImage } from './lib/download'
export { cn } from './lib/cn'

export type {
  Attachment,
  ChatCitation,
  ChatMessage,
  ChatRequestPayload,
  ChatRole,
  ChatStreamEvent,
  ImagePart,
  Locale,
  MessagePart,
  MessageStatus,
  TextPart,
} from './types/chat'
