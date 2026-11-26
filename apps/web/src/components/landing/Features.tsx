import type { ComponentType, SVGProps } from 'react'
import {
  BoltIcon,
  FileIcon,
  LayersIcon,
  SearchIcon,
  ServerIcon,
  ShieldIcon,
  useI18n,
} from '@ai-chat/chat-ui'

interface Feature {
  icon: ComponentType<SVGProps<SVGSVGElement>>
  title: string
  description: string
}

const FEATURES: Feature[] = [
  { icon: LayersIcon, title: 'feature.ingest.title', description: 'feature.ingest.desc' },
  { icon: FileIcon, title: 'feature.summary.title', description: 'feature.summary.desc' },
  { icon: SearchIcon, title: 'feature.rag.title', description: 'feature.rag.desc' },
  { icon: ShieldIcon, title: 'feature.tenant.title', description: 'feature.tenant.desc' },
  { icon: BoltIcon, title: 'feature.embed.title', description: 'feature.embed.desc' },
  { icon: ServerIcon, title: 'feature.private.title', description: 'feature.private.desc' },
]

const STACK = [
  'React 19',
  'Vite 7',
  'Tailwind CSS 4',
  'Node.js 22',
  'Express',
  'SSE',
  'SQLite',
  'Qdrant',
  'MinIO',
  'Docker',
]

export function Features() {
  const { t } = useI18n()

  return (
    <>
      <section id="features" className="mx-auto w-full max-w-6xl scroll-mt-24 px-6 pb-8">
        <div className="max-w-2xl">
          <h2 className="text-[26px] font-semibold tracking-[-0.02em] text-slate-900 sm:text-[32px]">
            {t('features.title')}
          </h2>
          <p className="mt-2.5 text-[14px] leading-relaxed text-slate-500">{t('features.subtitle')}</p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <article
              key={title}
              className="group rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[0_20px_40px_-28px_rgba(79,70,229,0.6)]"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600 transition group-hover:bg-brand-100">
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <h3 className="mt-3.5 text-[13.5px] font-semibold text-slate-900">{t(title)}</h3>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-500">{t(description)}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="stack" className="mx-auto w-full max-w-6xl scroll-mt-24 px-6 py-12">
        <div className="rounded-3xl border border-slate-200/80 bg-white/70 p-6 backdrop-blur sm:p-8">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
            <div className="min-w-[200px] flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                {t('nav.stack')}
              </p>
              <p className="mt-1.5 text-[13px] text-slate-500">{t('footer.built')}</p>
            </div>
            <ul className="flex flex-wrap gap-2">
              {STACK.map((item) => (
                <li
                  key={item}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11.5px] font-medium text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  )
}
