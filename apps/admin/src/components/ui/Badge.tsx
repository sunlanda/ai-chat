import { cn } from '@ai-chat/chat-ui'
import type { ReactNode } from 'react'

import type { DocumentStatus } from '../../api/types'

type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info'

const tones: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-600 ring-slate-200/70',
  brand: 'bg-indigo-50 text-indigo-700 ring-indigo-200/70',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
  warning: 'bg-amber-50 text-amber-700 ring-amber-200/70',
  danger: 'bg-rose-50 text-rose-700 ring-rose-200/70',
  info: 'bg-sky-50 text-sky-700 ring-sky-200/70',
}

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: Tone
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium ring-1 ring-inset',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export const STATUS_LABELS: Record<DocumentStatus, { label: string; tone: Tone }> = {
  queued: { label: '排队中', tone: 'neutral' },
  extracting: { label: '解析文档', tone: 'info' },
  chunking: { label: '切分章节', tone: 'info' },
  summarizing: { label: '分类总结', tone: 'brand' },
  embedding: { label: '向量化', tone: 'brand' },
  ready: { label: '已学习', tone: 'success' },
  failed: { label: '学习失败', tone: 'danger' },
}

export const isProcessing = (status: DocumentStatus): boolean =>
  status === 'queued' || status === 'extracting' || status === 'chunking' || status === 'summarizing' || status === 'embedding'

export function StatusBadge({ status }: { status: DocumentStatus }) {
  const meta = STATUS_LABELS[status]
  return (
    <Badge tone={meta.tone}>
      {isProcessing(status) ? (
        <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-current" />
      ) : null}
      {meta.label}
    </Badge>
  )
}
