import { useAutoScroll } from '../../hooks/useAutoScroll'
import type { ChatMessage, ImagePart } from '../../types/chat'
import { MessageBubble } from './MessageBubble'
import { QuickReplies } from './QuickReplies'
import { TypingIndicator } from './TypingIndicator'

interface MessageListProps {
  messages: ChatMessage[]
  streaming: boolean
  quickReplies: string[]
  onQuickReply: (text: string) => void
  onImageClick: (image: ImagePart) => void
}

const textLength = (message: ChatMessage): number =>
  message.parts.reduce((total, part) => total + (part.type === 'text' ? part.text.length : 0), 0)

export function MessageList({ messages, streaming, quickReplies, onQuickReply, onImageClick }: MessageListProps) {
  const last = messages[messages.length - 1]
  const scrollKey = `${messages.length}:${last ? textLength(last) : 0}:${last?.parts.length ?? 0}`
  const { ref, onScroll } = useAutoScroll<HTMLDivElement>(scrollKey)

  const showQuickReplies = messages.every((message) => message.kind === 'greeting')
  const showTyping = streaming && last?.role === 'assistant' && last.parts.length === 0

  return (
    <div
      ref={ref}
      onScroll={onScroll}
      className="chat-scroll flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-4"
      role="log"
      aria-live="polite"
      aria-relevant="additions text"
    >
      {messages.map((message) => {
        if (showTyping && message.id === last?.id) return <TypingIndicator key={message.id} />
        return <MessageBubble key={message.id} message={message} onImageClick={onImageClick} />
      })}

      {showQuickReplies ? (
        <QuickReplies options={quickReplies} onSelect={onQuickReply} disabled={streaming} />
      ) : null}
    </div>
  )
}
