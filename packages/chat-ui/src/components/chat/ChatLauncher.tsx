import { cn } from '../../lib/cn'
import { useChatConfig } from '../../lib/chatContext'
import { useI18n } from '../../lib/i18n'
import { ChatIcon } from '../ui/Icons'

interface ChatLauncherProps {
  onOpen: () => void
}

export function ChatLauncher({ onOpen }: ChatLauncherProps) {
  const { t } = useI18n()
  const { position } = useChatConfig()
  const left = position === 'bottom-left'

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t('widget.launcher')}
      title={t('widget.launcher')}
      className={cn(
        'group fixed bottom-6 z-40 grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_18px_40px_-12px_rgba(79,70,229,0.85)] transition duration-300 hover:scale-105 hover:shadow-[0_22px_50px_-12px_rgba(79,70,229,0.95)] focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 active:scale-95',
        left ? 'left-6' : 'right-6',
      )}
    >
      <span aria-hidden className="absolute inset-0 animate-pulse-ring rounded-full bg-brand-400/50" />
      <ChatIcon className="relative h-6 w-6" />
      <span
        className={cn(
          'pointer-events-none absolute hidden whitespace-nowrap rounded-full bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100 sm:block',
          left ? 'left-[68px]' : 'right-[68px]',
        )}
      >
        {t('widget.launcher')}
      </span>
    </button>
  )
}
