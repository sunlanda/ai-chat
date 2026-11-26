import { useI18n } from '../../lib/i18n'
import { cn } from '../../lib/cn'

interface QuickRepliesProps {
  options: string[]
  onSelect: (text: string) => void
  disabled?: boolean
}

export function QuickReplies({ options, onSelect, disabled = false }: QuickRepliesProps) {
  const { t } = useI18n()

  return (
    <div className="animate-bubble-in space-y-2 pl-1">
      <p className="text-[11px] font-medium tracking-wide text-slate-400">{t('widget.quickRepliesLabel')}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(option)}
            className={cn(
              'rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[12px] text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition',
              'hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700',
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400',
              'disabled:cursor-not-allowed disabled:opacity-50',
            )}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  )
}
