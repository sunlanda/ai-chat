import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useChat } from '../../hooks/useChat'
import { ChatConfigProvider, useChatConfig } from '../../lib/chatContext'
import {
  buildLocalConfig,
  resolveChatConfig,
  themeVariables,
  type ChatConfig,
  type ResolvedChatConfig,
} from '../../lib/config'
import { cn } from '../../lib/cn'
import { I18nProvider, useI18n, useOptionalI18n } from '../../lib/i18n'
import type { ImagePart } from '../../types/chat'
import { ChatHeader } from './ChatHeader'
import { ChatLauncher } from './ChatLauncher'
import { Composer } from './Composer'
import { ImageLightbox } from './ImageLightbox'
import { MessageList } from './MessageList'

export interface ChatWidgetProps extends ChatConfig {
  /** Controlled open state. Omit to let the widget manage it internally. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

interface WidgetBodyProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

function WidgetBody({ open, onOpenChange }: WidgetBodyProps) {
  const { t, locale } = useI18n()
  const config = useChatConfig()
  const [internalOpen, setInternalOpen] = useState(config.openByDefault)
  const [preview, setPreview] = useState<ImagePart | null>(null)

  const isControlled = open !== undefined
  const isOpen = isControlled ? open : internalOpen

  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) setInternalOpen(next)
      onOpenChange?.(next)
    },
    [isControlled, onOpenChange],
  )

  const { messages, status, send, stop } = useChat({ sessionId: config.sessionId })
  const streaming = status === 'streaming'
  const left = config.position === 'bottom-left'

  const theme = useMemo(() => themeVariables(config.themeColor) as CSSProperties, [config.themeColor])

  const quickReplies = config.quickReplies[locale] ?? [
    t('quick.price'),
    t('quick.shipping'),
    t('quick.returns'),
    t('quick.human'),
  ]

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !preview) setOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, preview, setOpen])

  return (
    <div className="ai-chat-theme" style={theme}>
      {!isOpen ? <ChatLauncher onOpen={() => setOpen(true)} /> : null}

      {isOpen ? (
        <section
          role="dialog"
          aria-label={config.botName || t('widget.title')}
          aria-modal="false"
          className={cn(
            'fixed inset-0 z-50 flex animate-panel-in flex-col overflow-hidden bg-white sm:inset-auto sm:bottom-24 sm:h-[620px] sm:max-h-[calc(100dvh-8rem)] sm:w-[400px] sm:rounded-[26px] sm:border sm:border-slate-200/80 sm:shadow-[0_36px_90px_-32px_rgba(15,23,42,0.55)]',
            left ? 'sm:left-6' : 'sm:right-6',
          )}
        >
          <ChatHeader onClose={() => setOpen(false)} />

          <div className="flex min-h-0 flex-1 flex-col bg-[#f7f8fc]">
            <MessageList
              messages={messages}
              streaming={streaming}
              quickReplies={quickReplies}
              onQuickReply={(text) => {
                void send(text)
              }}
              onImageClick={setPreview}
            />
          </div>

          <Composer
            streaming={streaming}
            onSend={(text, images) => {
              void send(text, images)
            }}
            onStop={stop}
          />
        </section>
      ) : null}

      <ImageLightbox image={preview} onClose={() => setPreview(null)} />
    </div>
  )
}

/**
 * The embeddable widget: a floating launcher plus a chat panel anchored to the
 * bottom-right (bottom-left) corner, full screen on phones.
 *
 * Branding is fetched from the tenant configuration on first mount; until it
 * arrives (or after 1.2s, whichever is first) local defaults are used so the
 * launcher is never missing. Without a `tenantKey` there is nothing to fetch, so
 * the config is resolved synchronously and the launcher paints immediately.
 */
export function ChatWidget(props: ChatWidgetProps) {
  const { open, onOpenChange, ...config } = props
  const ambient = useOptionalI18n()
  const [resolved, setResolved] = useState<ResolvedChatConfig | null>(() =>
    config.tenantKey ? null : buildLocalConfig(config),
  )

  const configRef = useRef(config)
  configRef.current = config

  useEffect(() => {
    if (!configRef.current.tenantKey) {
      // Local mode: props are the source of truth, nothing to fetch. Still pick
      // up prop changes so a controlled integrator can restyle at runtime.
      setResolved(buildLocalConfig(configRef.current))
      return
    }

    let cancelled = false
    const fallback = setTimeout(() => {
      if (!cancelled) setResolved((current) => current ?? buildLocalConfig(configRef.current))
    }, 1_200)

    void resolveChatConfig(configRef.current).then((next) => {
      if (!cancelled) setResolved(next)
    })

    return () => {
      cancelled = true
      clearTimeout(fallback)
    }
  }, [])

  if (!resolved) return null

  const body = <WidgetBody open={open} onOpenChange={onOpenChange} />

  // Reuse the host page's language state when it already provides one.
  if (ambient) return <ChatConfigProvider value={resolved}>{body}</ChatConfigProvider>

  return (
    <I18nProvider initialLocale={resolved.locale}>
      <ChatConfigProvider value={resolved}>{body}</ChatConfigProvider>
    </I18nProvider>
  )
}
