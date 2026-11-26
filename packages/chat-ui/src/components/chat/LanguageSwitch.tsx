import { cn } from '../../lib/cn'
import { SUPPORTED_LOCALES, useI18n } from '../../lib/i18n'

const LABEL: Record<string, string> = { 'zh-CN': '中', 'en-US': 'EN' }

export function LanguageSwitch() {
  const { locale, setLocale, t } = useI18n()

  return (
    <div
      role="group"
      aria-label={t('lang.label')}
      className="flex items-center gap-0.5 rounded-full bg-slate-100 p-0.5"
    >
      {SUPPORTED_LOCALES.map((option) => {
        const active = option === locale
        return (
          <button
            key={option}
            type="button"
            onClick={() => setLocale(option)}
            aria-pressed={active}
            aria-label={option === 'zh-CN' ? '中文' : 'English'}
            className={cn(
              'rounded-full px-2 py-1 text-[11px] font-semibold leading-none transition',
              active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-600',
            )}
          >
            {LABEL[option]}
          </button>
        )
      })}
    </div>
  )
}
