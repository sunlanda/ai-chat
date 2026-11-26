import { useState } from 'react'
import { CheckIcon, CopyIcon, useI18n } from '@ai-chat/chat-ui'
import { TenantKey } from '../../lib/env'

const API_ORIGIN = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/+$/, '') || ''

export function EmbedSnippet() {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)

  const origin = API_ORIGIN || (typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.com')
  const snippet = `<script src="${origin}/embed/chat-widget.js" data-tenant="${TenantKey}" defer></script>`

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(snippet)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1_800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section id="embed" className="mx-auto w-full max-w-6xl scroll-mt-24 px-6 py-10">
      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-slate-950 p-6 shadow-[0_40px_80px_-50px_rgba(15,23,42,0.8)] sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-[20px] font-semibold tracking-tight text-white sm:text-[24px]">{t('embed.title')}</h2>
            <p className="mt-1.5 text-[12.5px] text-slate-400">{t('embed.subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-2 text-[12px] font-medium text-white transition hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            {copied ? <CheckIcon className="h-3.5 w-3.5" /> : <CopyIcon className="h-3.5 w-3.5" />}
            {copied ? t('embed.copied') : t('embed.copy')}
          </button>
        </div>

        <pre className="mt-5 overflow-x-auto rounded-2xl border border-white/10 bg-black/40 p-4 text-[12px] leading-relaxed text-emerald-300">
          <code>{snippet}</code>
        </pre>

        <p className="mt-3 text-[11.5px] text-slate-500">{t('embed.note')}</p>
      </div>
    </section>
  )
}
