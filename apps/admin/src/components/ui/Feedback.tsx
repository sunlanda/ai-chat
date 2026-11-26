import type { ReactNode } from 'react'

export function Spinner({ className = 'size-4' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`${className} inline-block animate-spin rounded-full border-2 border-slate-300 border-t-indigo-500`}
    />
  )
}

export function LoadingBlock({ label = '加载中…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-14 text-[13px] text-slate-400">
      <Spinner />
      {label}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon ? (
        <div className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">{icon}</div>
      ) : null}
      <p className="text-[13.5px] font-medium text-slate-700">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-slate-400">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-700">
      <span>{message}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="focus-ring rounded-lg bg-white px-2.5 py-1 text-[12px] font-medium text-rose-700 ring-1 ring-rose-200"
        >
          重试
        </button>
      ) : null}
    </div>
  )
}
