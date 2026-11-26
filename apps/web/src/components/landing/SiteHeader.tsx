import { ChatIcon, GithubIcon, LanguageSwitch, useI18n } from '@ai-chat/chat-ui'

interface SiteHeaderProps {
  onOpenChat: () => void
}

const CONSOLE_URL = '/admin'

export function SiteHeader({ onOpenChat }: SiteHeaderProps) {
  const { t } = useI18n()

  return (
    <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-6">
      <a href="#top" className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_10px_24px_-12px_rgba(79,70,229,0.9)]">
          <ChatIcon className="h-[18px] w-[18px]" />
        </span>
        <span className="text-[13.5px] font-semibold tracking-tight text-slate-900">{t('brand.name')}</span>
      </a>

      <nav className="hidden items-center gap-8 text-[13px] text-slate-500 md:flex">
        <a href="#features" className="transition hover:text-slate-900">
          {t('nav.features')}
        </a>
        <a href="#embed" className="transition hover:text-slate-900">
          {t('nav.stack')}
        </a>
        <a href={CONSOLE_URL} className="transition hover:text-slate-900">
          {t('nav.console')}
        </a>
      </nav>

      <div className="flex items-center gap-2">
        <LanguageSwitch />
        <a
          href="https://github.com/sunlanda/ai-chat"
          target="_blank"
          rel="noreferrer noopener"
          className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-[12.5px] font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:text-slate-900 sm:flex"
        >
          <GithubIcon className="h-4 w-4" />
          {t('nav.github')}
        </a>
        <button
          type="button"
          onClick={onOpenChat}
          className="rounded-full bg-slate-900 px-4 py-2 text-[12.5px] font-medium text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300"
        >
          {t('hero.cta')}
        </button>
      </div>
    </header>
  )
}
