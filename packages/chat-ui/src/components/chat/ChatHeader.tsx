import { useChatConfig } from '../../lib/chatContext'
import { useI18n } from '../../lib/i18n'
import { CloseIcon, SparklesIcon } from '../ui/Icons'
import { LanguageSwitch } from './LanguageSwitch'

interface ChatHeaderProps {
  onClose: () => void
}

export function ChatHeader({ onClose }: ChatHeaderProps) {
  const { t } = useI18n()
  const config = useChatConfig()

  return (
    <header className="flex items-center gap-3 border-b border-slate-200/70 bg-white/95 px-4 py-3 backdrop-blur">
      <div className="relative shrink-0">
        <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_8px_20px_-10px_rgba(79,70,229,0.9)]">
          <SparklesIcon className="h-5 w-5" />
        </div>
        <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
      </div>

      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[13.5px] font-semibold text-slate-900">
          {config.botName || t('widget.title')}
        </h2>
        <p className="flex items-center gap-1 truncate text-[11px] text-slate-500">
          <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
          {config.subtitle || t('widget.subtitle')}
        </p>
      </div>

      <LanguageSwitch />

      <button
        type="button"
        onClick={onClose}
        aria-label={t('widget.close')}
        title={t('widget.close')}
        className="grid h-8 w-8 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      >
        <CloseIcon className="h-[18px] w-[18px]" />
      </button>
    </header>
  )
}
