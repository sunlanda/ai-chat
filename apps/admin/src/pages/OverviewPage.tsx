import {
  ArrowRightIcon,
  BookIcon,
  ChatIcon,
  CheckIcon,
  FileIcon,
  LayersIcon,
  RefreshIcon,
  ServerIcon,
  SparklesIcon,
  UploadIcon,
} from '@ai-chat/chat-ui'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'

import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { PageHeader } from '../components/PageHeader'
import { Badge, StatusBadge, isProcessing } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { CopyButton } from '../components/ui/CopyButton'
import { EmptyState, ErrorNote, LoadingBlock } from '../components/ui/Feedback'
import { formatBytes, formatNumber, formatRelative } from '../lib/format'
import { useAsync, usePolling } from '../lib/useAsync'

function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'slate',
}: {
  label: string
  value: string
  hint: ReactNode
  icon: ReactNode
  tone?: 'slate' | 'indigo' | 'emerald' | 'amber'
}) {
  const tones = {
    slate: 'bg-slate-100 text-slate-500',
    indigo: 'bg-indigo-50 text-indigo-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
  } as const

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between">
        <span className="text-[12px] font-medium text-slate-500">{label}</span>
        <span className={`flex size-7 items-center justify-center rounded-lg ${tones[tone]}`}>{icon}</span>
      </div>
      <p className="mt-2 text-[26px] font-semibold leading-none tracking-tight tabular-nums text-slate-900">{value}</p>
      <p className="mt-1.5 text-[11.5px] text-slate-400">{hint}</p>
    </Card>
  )
}

const STEP_ITEMS = [
  { title: '批量上传文档', text: '支持 PDF / DOCX / Markdown / TXT，可一次拖入多份' },
  { title: '等待自动学习', text: '解析 → 切章 → 分类摘要 → 向量化，全部在后台完成' },
  { title: '复制嵌入代码', text: '把一段 script 贴到你的网站，右下角就出现客服' },
]

export function OverviewPage() {
  const { stats, settings, tenant, refresh } = useAuth()

  const documents = useAsync((signal) => api.documents.list({ pageSize: 6 }, signal), [])
  const health = useAsync((signal) => api.health(signal), [])

  const processing = documents.data?.items.filter((item) => isProcessing(item.status)).length ?? 0

  usePolling(() => {
    documents.reload()
    void refresh({ silent: true })
  }, processing > 0 || (stats?.processing ?? 0) > 0 ? 3500 : 0)

  const embedSnippet = useMemo(() => {
    const origin = typeof window === 'undefined' ? '' : window.location.origin
    return `<script src="${origin}/embed/chat-widget.js" data-tenant="${tenant?.publicKey ?? 'pk_live_…'}" defer></script>`
  }, [tenant?.publicKey])

  return (
    <>
      <PageHeader
        title="概览"
        description="知识库的整体健康状况、最近学习的文档，以及前台接入方式。"
        actions={
          <>
            <Button
              variant="secondary"
              icon={<RefreshIcon className={`size-4 ${documents.loading ? 'animate-spin' : ''}`} />}
              onClick={() => {
                documents.reload()
                void refresh({ silent: true })
              }}
            >
              刷新
            </Button>
            <Link to="/documents">
              <Button variant="primary" icon={<UploadIcon className="size-4" />}>
                上传文档
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard
          label="已学习文档"
          value={`${formatNumber(stats?.ready ?? 0)}`}
          hint={`共 ${formatNumber(stats?.documents ?? 0)} 份，失败 ${stats?.failed ?? 0} 份`}
          icon={<BookIcon className="size-4" />}
          tone="indigo"
        />
        <StatCard
          label="知识分片"
          value={formatNumber(stats?.chunks ?? 0)}
          hint="每个分片都是可被引用的最小单位"
          icon={<LayersIcon className="size-4" />}
          tone="emerald"
        />
        <StatCard
          label="学习中"
          value={formatNumber(stats?.processing ?? 0)}
          hint={stats?.processing ? '进度会自动刷新' : '队列空闲'}
          icon={<SparklesIcon className="size-4" />}
          tone="amber"
        />
        <StatCard
          label="访客会话"
          value={formatNumber(stats?.conversations ?? 0)}
          hint={`累计 ${formatNumber(stats?.messages ?? 0)} 条消息`}
          icon={<ChatIcon className="size-4" />}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2 lg:self-start">
          <CardHeader
            title="最近学习的文档"
            description="包含分类、章节数与向量化进度。"
            actions={
              <Link
                to="/documents"
                className="focus-ring inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[12.5px] font-medium text-indigo-600 hover:text-indigo-700"
              >
                全部文档
                <ArrowRightIcon className="size-3.5" />
              </Link>
            }
          />

          {documents.error ? (
            <div className="p-4">
              <ErrorNote message={documents.error} onRetry={documents.reload} />
            </div>
          ) : documents.loading && !documents.data ? (
            <LoadingBlock />
          ) : documents.data && documents.data.items.length === 0 ? (
            <EmptyState
              icon={<FileIcon className="size-5" />}
              title="还没有文档"
              description="上传第一份产品手册或 FAQ，机器人就能开始回答问题了。"
              action={
                <Link to="/documents">
                  <Button variant="primary" size="sm" icon={<UploadIcon className="size-3.5" />}>
                    去上传
                  </Button>
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {documents.data?.items.map((doc) => (
                <li key={doc.id}>
                  <Link
                    to={`/documents/${doc.id}`}
                    className="focus-ring group flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/80"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 group-hover:bg-white group-hover:shadow-sm">
                      <FileIcon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium text-slate-800">{doc.title}</p>
                      <p className="mt-0.5 truncate text-[11.5px] text-slate-400">
                        {doc.category ?? '未分类'} · {doc.chapters.length} 章 · {doc.chunkCount} 分片 ·{' '}
                        {formatBytes(doc.size)} · {formatRelative(doc.updatedAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {isProcessing(doc.status) ? (
                        <span className="text-[11.5px] tabular-nums text-slate-400">{doc.progress}%</span>
                      ) : null}
                      <StatusBadge status={doc.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader title="运行状态" description="当前启用的模型与存储后端。" />
            <div className="space-y-2.5 p-4">
              {health.data ? (
                <>
                  <ProviderRow label="对话模型" value={health.data.providers.llm} fallback={health.data.providers.llm === 'extractive-fallback'} />
                  <ProviderRow label="Embedding" value={health.data.providers.embedding} />
                  <ProviderRow label="向量库" value={health.data.providers.vector} />
                  <ProviderRow label="文件存储" value={health.data.providers.storage} />
                  <p className="pt-1 text-[11px] text-slate-400">
                    已运行 {Math.floor(health.data.uptime / 60)} 分钟 · {health.data.env}
                  </p>
                </>
              ) : health.error ? (
                <ErrorNote message={health.error} onRetry={health.reload} />
              ) : (
                <LoadingBlock label="读取状态…" />
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="接入代码" description={settings ? `${settings.botName} · ${settings.themeColor}` : undefined} />
            <div className="p-4">
              <pre className="scrollbar-slim overflow-x-auto whitespace-pre-wrap break-all rounded-xl bg-slate-900 px-3 py-2.5 text-[11px] leading-relaxed text-slate-200">
                <code>{embedSnippet}</code>
              </pre>
              <div className="mt-2 flex items-center justify-between">
                <CopyButton value={embedSnippet} label="复制代码" />
                <Link
                  to="/settings"
                  className="focus-ring inline-flex items-center gap-1 rounded-lg text-[12px] font-medium text-indigo-600 hover:text-indigo-700"
                >
                  外观设置
                  <ArrowRightIcon className="size-3.5" />
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Card className="mt-5">
        <CardHeader title="三步上线" description="从零到线上客服，通常不到五分钟。" />
        <ol className="grid gap-4 p-5 sm:grid-cols-3">
          {STEP_ITEMS.map((step, index) => (
            <li key={step.title} className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[11.5px] font-semibold text-indigo-600">
                {index + 1}
              </span>
              <div>
                <p className="text-[13px] font-medium text-slate-800">{step.title}</p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-slate-500">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </>
  )
}

function ProviderRow({ label, value, fallback = false }: { label: string; value: string; fallback?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-1.5 text-[12.5px] text-slate-500">
        <ServerIcon className="size-3.5 text-slate-300" />
        {label}
      </span>
      {fallback ? (
        <Badge tone="warning">
          <CheckIcon className="size-3" />
          内置降级
        </Badge>
      ) : (
        <span className="max-w-[55%] truncate font-mono text-[11.5px] text-slate-600">{value}</span>
      )}
    </div>
  )
}
