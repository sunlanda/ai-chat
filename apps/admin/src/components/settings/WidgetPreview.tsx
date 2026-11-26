import { ArrowUpIcon, ChatIcon, CloseIcon, GlobeIcon, PaperclipIcon, SparklesIcon } from '@ai-chat/chat-ui'

import type { Locale, TenantSettings } from '../../api/types'

/**
 * Static mock of the embedded widget so operators can judge a colour or
 * wording change before saving. It intentionally mirrors the real chat-ui
 * layout (header → greeting bubble → quick replies → composer) without
 * mounting the actual component tree.
 */
export function WidgetPreview({ settings, locale }: { settings: TenantSettings; locale: Locale }) {
  const color = /^#[0-9a-fA-F]{6}$/.test(settings.themeColor) ? settings.themeColor : '#4f46e5'
  const gradient = `linear-gradient(135deg, ${color}, color-mix(in oklab, ${color} 72%, #000))`
  const greeting = settings.greeting[locale] || settings.greeting['zh-CN'] || '你好，有什么可以帮你的？'
  const quickReplies = (settings.quickReplies[locale] ?? []).filter(Boolean).slice(0, 4)

  return (
    <div className="flex flex-col items-center">
      <div className="w-full max-w-[300px] overflow-hidden rounded-[18px] border border-slate-200/80 bg-white shadow-[0_20px_50px_-24px_rgba(15,23,42,0.45)]">
        {/* header */}
        <div className="relative px-4 py-3.5 text-white" style={{ backgroundImage: gradient }}>
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-full bg-white/20 ring-1 ring-white/30 backdrop-blur">
              <SparklesIcon className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold leading-tight">{settings.botName || '智能客服'}</p>
              <p className="truncate text-[10.5px] leading-tight text-white/70">
                {settings.subtitle || '通常几秒内回复'}
              </p>
            </div>
            <span className="rounded-md p-1 text-white/70">
              <CloseIcon className="size-3.5" />
            </span>
          </div>
        </div>

        {/* body */}
        <div className="space-y-2.5 bg-[#f7f8fa] px-3.5 py-3.5">
          <div className="flex gap-2">
            <span className="mt-auto flex size-6 shrink-0 items-center justify-center rounded-full bg-white text-slate-400 ring-1 ring-slate-200">
              <SparklesIcon className="size-3" />
            </span>
            <p className="max-w-[78%] whitespace-pre-line rounded-2xl rounded-bl-md bg-white px-3 py-2 text-[11.5px] leading-[1.65] text-slate-700 shadow-sm ring-1 ring-slate-200/70">
              {greeting}
            </p>
          </div>

          {quickReplies.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pl-8">
              {quickReplies.map((reply) => (
                <span
                  key={reply}
                  className="rounded-full border bg-white px-2 py-0.5 text-[10.5px] text-slate-600"
                  style={{ borderColor: `color-mix(in oklab, ${color} 35%, #e2e8f0)` }}
                >
                  {reply}
                </span>
              ))}
            </div>
          ) : null}

          <div className="flex justify-end pl-8">
            <p
              className="max-w-[78%] rounded-2xl rounded-br-md px-3 py-2 text-[11.5px] leading-relaxed text-white shadow-sm"
              style={{ backgroundColor: color }}
            >
              支持七天无理由退货吗？
            </p>
          </div>

          <div className="flex gap-2">
            <span className="mt-auto flex size-6 shrink-0 items-center justify-center rounded-full bg-white text-slate-400 ring-1 ring-slate-200">
              <SparklesIcon className="size-3" />
            </span>
            <div className="max-w-[80%] rounded-2xl rounded-bl-md bg-white px-3 py-2 text-[11.5px] leading-[1.65] text-slate-700 shadow-sm ring-1 ring-slate-200/70">
              可以的。签收后 7 天内，商品未使用且包装完好即可申请退货，运费由我们承担。
              <span className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-400">
                <span className="rounded px-1 py-0.5 ring-1 ring-slate-200">1</span>
                售后与退换 · 退货政策
              </span>
            </div>
          </div>
        </div>

        {/* composer */}
        <div className="flex items-center gap-1.5 border-t border-slate-100 bg-white px-2.5 py-2">
          <span className="p-1 text-slate-300">
            <PaperclipIcon className="size-3.5" />
          </span>
          <span className="flex-1 text-[11px] text-slate-300">输入你的问题…</span>
          <span className="p-1 text-slate-300">
            <GlobeIcon className="size-3.5" />
          </span>
          <span className="flex size-7 items-center justify-center rounded-full text-white" style={{ backgroundColor: color }}>
            <ArrowUpIcon className="size-3.5" />
          </span>
        </div>
      </div>

      {/* launcher */}
      <div className="mt-4 flex w-full max-w-[300px] justify-end pr-1">
        <span
          className="flex size-11 items-center justify-center rounded-full text-white shadow-lg"
          style={{ backgroundColor: color, boxShadow: `0 10px 24px -8px color-mix(in oklab, ${color} 70%, transparent)` }}
        >
          <ChatIcon className="size-5" />
        </span>
      </div>
    </div>
  )
}
