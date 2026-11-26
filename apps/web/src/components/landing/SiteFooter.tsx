import { ChatIcon, useI18n } from '@ai-chat/chat-ui'

export function SiteFooter() {
  const { t } = useI18n()

  return (
    <footer className="mt-4 border-t border-slate-200/80 bg-white/60 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-6 py-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 text-white">
            <ChatIcon className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[12.5px] font-semibold text-slate-800">{t('brand.name')}</p>
            <p className="text-[11px] text-slate-400">{t('footer.tagline')}</p>
          </div>
        </div>

        <div className="flex flex-col gap-1 text-[11px] text-slate-400 sm:items-end">
          <p>{t('footer.built')}</p>
          <p>
            © {new Date().getFullYear()} Aurora · {t('footer.rights')}
          </p>
        </div>
      </div>
    </footer>
  )
}
