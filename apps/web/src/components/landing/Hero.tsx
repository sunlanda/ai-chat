import { ArrowRightIcon, ArrowUpIcon, BoltIcon, BookIcon, SparklesIcon, useI18n } from '@ai-chat/chat-ui'

interface HeroProps {
  onOpenChat: () => void
}

export function Hero({ onOpenChat }: HeroProps) {
  const { t } = useI18n()

  const stats = [
    { value: t('hero.stat1Value'), label: t('hero.stat1Label') },
    { value: t('hero.stat2Value'), label: t('hero.stat2Label') },
    { value: t('hero.stat3Value'), label: t('hero.stat3Label') },
  ]

  return (
    <section className="mx-auto grid w-full max-w-6xl items-center gap-14 px-6 pb-20 pt-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:pb-28 lg:pt-14">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200/70 bg-white/80 px-3 py-1 text-[11.5px] font-medium text-brand-700 shadow-[0_2px_8px_rgba(79,70,229,0.08)] backdrop-blur">
          <SparklesIcon className="h-3.5 w-3.5" />
          {t('hero.badge')}
        </span>

        <h1 className="mt-5 text-[34px] font-semibold leading-[1.1] tracking-[-0.025em] text-slate-900 sm:text-5xl lg:text-[54px]">
          {t('hero.titleLead')}
          <br className="hidden sm:block" />
          <span className="bg-gradient-to-r from-brand-600 via-brand-500 to-brand-400 bg-clip-text text-transparent">
            {t('hero.titleAccent')}
          </span>
        </h1>

        <p className="mt-5 max-w-[540px] text-[14.5px] leading-[1.75] text-slate-500">{t('hero.desc')}</p>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenChat}
            className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-br from-brand-500 to-brand-700 px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_16px_36px_-14px_rgba(79,70,229,0.95)] transition hover:brightness-105 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300"
          >
            {t('hero.cta')}
            <ArrowRightIcon className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
          </button>
          <a
            href="#embed"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-5 py-2.5 text-[13px] font-medium text-slate-700 backdrop-blur transition hover:border-slate-300 hover:text-slate-900"
          >
            {t('hero.ctaSecondary')}
          </a>
          <span className="text-[11.5px] text-slate-400">{t('hero.note')}</span>
        </div>

        <dl className="mt-9 grid max-w-[440px] grid-cols-3 gap-4 border-t border-slate-200/80 pt-6">
          {stats.map((stat) => (
            <div key={stat.label}>
              <dt className="text-[10.5px] uppercase tracking-[0.14em] text-slate-400">{stat.label}</dt>
              <dd className="mt-1 text-[15px] font-semibold tracking-tight text-slate-900">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="relative mx-auto w-full max-w-[420px]">
        <div
          aria-hidden
          className="absolute -inset-8 -z-10 rounded-[48px] bg-gradient-to-br from-brand-300/35 via-brand-200/30 to-transparent blur-3xl"
        />

        <div className="relative overflow-hidden rounded-[28px] border border-white/80 bg-white/95 shadow-[0_50px_90px_-45px_rgba(30,27,75,0.5)] backdrop-blur">
          <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white">
              <SparklesIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-semibold text-slate-900">{t('hero.previewName')}</p>
              <p className="flex items-center gap-1 truncate text-[10.5px] text-slate-500">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {t('hero.previewStatus')}
              </p>
            </div>
            <div className="flex gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-200" />
              <span className="h-1.5 w-1.5 rounded-full bg-slate-200" />
              <span className="h-1.5 w-1.5 rounded-full bg-slate-200" />
            </div>
          </div>

          <div className="space-y-3 bg-[#f7f8fc] px-4 py-4">
            <div className="ml-auto max-w-[80%] rounded-[16px] rounded-br-[5px] bg-gradient-to-br from-brand-500 to-brand-700 px-3 py-2 text-[12px] leading-relaxed text-white shadow-sm">
              {t('hero.previewUser')}
            </div>
            <div className="max-w-[88%] whitespace-pre-line rounded-[16px] rounded-bl-[5px] border border-slate-200/80 bg-white px-3 py-2 text-[12px] leading-relaxed text-slate-700 shadow-sm">
              {t('hero.previewBot')}
            </div>
            <div className="max-w-[68%] overflow-hidden rounded-[16px] border border-slate-200/80 bg-white p-1.5 shadow-sm">
              <img
                src="/samples/aurora-headphones.png"
                alt={t('hero.previewImageCaption')}
                className="h-28 w-full rounded-[11px] object-cover"
              />
              <p className="flex items-center gap-1 px-1 pb-0.5 pt-1 text-[9.5px] text-slate-400">
                <BookIcon className="h-2.5 w-2.5" />
                {t('hero.previewImageCaption')}
              </p>
            </div>
            <div className="ml-auto w-fit rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-500 shadow-sm">
              {t('hero.previewReply')}
            </div>
          </div>

          <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-3">
            <div className="flex h-8 flex-1 items-center rounded-full bg-slate-100 px-3 text-[11px] text-slate-400">
              {t('hero.previewPlaceholder')}
            </div>
            <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white">
              <ArrowUpIcon className="h-4 w-4" />
            </span>
          </div>
        </div>

        <div className="absolute -right-5 top-20 hidden animate-float-slow items-center gap-1.5 rounded-full border border-white/70 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-[0_12px_30px_-14px_rgba(15,23,42,0.4)] lg:flex">
          <BoltIcon className="h-3.5 w-3.5 text-brand-500" />
          {t('hero.badgeStream')}
        </div>

        <div className="absolute -left-7 bottom-[74px] hidden animate-float-slow items-center gap-1.5 rounded-full border border-white/70 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-[0_12px_30px_-14px_rgba(15,23,42,0.4)] [animation-delay:1.4s] lg:flex">
          <BookIcon className="h-3.5 w-3.5 text-emerald-500" />
          {t('hero.badgeImage')}
        </div>
      </div>
    </section>
  )
}
