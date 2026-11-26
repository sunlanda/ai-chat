import { assetUrl } from '../../lib/api'
import { useChatConfig } from '../../lib/chatContext'
import { cn } from '../../lib/cn'
import { useI18n } from '../../lib/i18n'
import type { ChatMessage, ImagePart } from '../../types/chat'
import { ImageIcon } from '../ui/Icons'
import { Citations } from './Citations'
import { RichText } from './RichText'

interface MessageBubbleProps {
  message: ChatMessage
  onImageClick: (image: ImagePart) => void
}

export function MessageBubble({ message, onImageClick }: MessageBubbleProps) {
  const { t, locale } = useI18n()
  const config = useChatConfig()
  const isUser = message.role === 'user'
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(
    new Date(message.createdAt),
  )
  const isStreaming = message.status === 'streaming'
  const greeting = message.kind === 'greeting' ? (config.greeting[locale] ?? t('widget.greeting')) : null
  const citations = message.citations ?? []

  return (
    <article
      className={cn('flex w-full animate-bubble-in', isUser ? 'justify-end' : 'justify-start')}
      data-role={message.role}
      data-testid={`message-${message.role}`}
    >
      <div className="flex max-w-[86%] flex-col gap-1">
        <div
          className={cn(
            'px-3.5 py-2.5',
            isUser
              ? 'rounded-[18px] rounded-br-[6px] bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_8px_20px_-10px_rgba(79,70,229,0.9)]'
              : 'rounded-[18px] rounded-bl-[6px] border border-slate-200/80 bg-white text-slate-700 shadow-[0_2px_12px_-8px_rgba(15,23,42,0.4)]',
          )}
        >
          <div className="space-y-2">
            {greeting ? <RichText text={greeting} /> : null}

            {message.parts.map((part, index) =>
              part.type === 'text' ? (
                <RichText
                  key={`text-${index}`}
                  text={part.text}
                  showCaret={isStreaming && index === message.parts.length - 1}
                />
              ) : (
                <button
                  key={`image-${index}`}
                  type="button"
                  onClick={() => onImageClick(part)}
                  className="group relative block w-full overflow-hidden rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                  aria-label={part.alt ?? t('message.tapToZoom')}
                >
                  <img
                    src={assetUrl(part.url)}
                    alt={part.alt ?? ''}
                    loading="lazy"
                    className="max-h-52 w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                  />
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-slate-900/60 to-transparent px-2 pb-1.5 pt-6 text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                    <ImageIcon className="h-3.5 w-3.5" />
                    {t('message.tapToZoom')}
                  </span>
                </button>
              ),
            )}
          </div>

          {!isUser && !isStreaming ? <Citations citations={citations} /> : null}
        </div>

        <div
          className={cn(
            'flex items-center gap-1.5 px-1 text-[10px] text-slate-400',
            isUser ? 'justify-end' : 'justify-start',
          )}
        >
          <time dateTime={new Date(message.createdAt).toISOString()}>{time}</time>
          {message.status === 'stopped' ? <span>{t('message.stopped')}</span> : null}
        </div>
      </div>
    </article>
  )
}
