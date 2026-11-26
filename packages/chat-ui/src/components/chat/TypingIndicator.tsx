import { useI18n } from '../../lib/i18n'

export function TypingIndicator() {
  const { t } = useI18n()

  return (
    <div className="flex w-full animate-bubble-in justify-start" data-testid="typing-indicator">
      <div className="flex items-center gap-1.5 rounded-[18px] rounded-bl-[6px] border border-slate-200/80 bg-white px-4 py-3 shadow-[0_2px_12px_-8px_rgba(15,23,42,0.4)]">
        <span className="sr-only">{t('message.typing')}</span>
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            aria-hidden
            className="h-1.5 w-1.5 animate-dot-bounce rounded-full bg-slate-400"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
    </div>
  )
}
