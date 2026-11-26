import { ArrowRightIcon, ChevronDownIcon, FileIcon, RefreshIcon, TrashIcon } from '@ai-chat/chat-ui'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { api } from '../api/client'
import type { DocumentChunk, IngestJob } from '../api/types'
import { PageHeader } from '../components/PageHeader'
import { Badge, StatusBadge, isProcessing } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState, ErrorNote, LoadingBlock, Spinner } from '../components/ui/Feedback'
import { useToast } from '../components/ui/Toast'
import { formatBytes, formatDateTime, formatNumber, formatRelative, truncate } from '../lib/format'
import { useAsync, usePolling } from '../lib/useAsync'

type Tab = 'chapters' | 'chunks' | 'jobs'

const TABS: { id: Tab; label: string }[] = [
  { id: 'chapters', label: '章节摘要' },
  { id: 'chunks', label: '分片原文' },
  { id: 'jobs', label: '学习日志' },
]

const JOB_TONE: Record<string, 'success' | 'danger' | 'warning' | 'neutral'> = {
  done: 'success',
  failed: 'danger',
  running: 'warning',
  queued: 'neutral',
}

export function DocumentDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { push } = useToast()

  const [tab, setTab] = useState<Tab>('chapters')
  const [openChapter, setOpenChapter] = useState<number | null>(0)
  const [chunks, setChunks] = useState<DocumentChunk[]>([])
  const [chunkTotal, setChunkTotal] = useState(0)
  const [loadingMore, setLoadingMore] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [relearning, setRelearning] = useState(false)

  const detail = useAsync((signal) => api.documents.detail(id, signal), [id])
  const document = detail.data?.document ?? null
  const processing = document ? isProcessing(document.status) : false

  usePolling(() => detail.reload(), processing ? 2500 : 0)

  // Reset the lazily-loaded chunk list whenever the document (or its version) changes.
  useEffect(() => {
    setChunks([])
    setChunkTotal(0)
  }, [id, document?.chunkCount])

  const loadChunks = async (offset: number) => {
    setLoadingMore(true)
    try {
      const page = await api.documents.chunks(id, { limit: 20, offset })
      setChunks((current) => (offset === 0 ? page.items : [...current, ...page.items]))
      setChunkTotal(page.total)
    } catch (cause) {
      push(cause instanceof Error ? cause.message : '加载分片失败', 'error')
    } finally {
      setLoadingMore(false)
    }
  }

  useEffect(() => {
    if (tab === 'chunks' && chunks.length === 0 && document) void loadChunks(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, document?.id])

  const onRelearn = async () => {
    if (!document) return
    setRelearning(true)
    try {
      await api.documents.relearn(document.id)
      push('已重新进入学习队列', 'success')
      detail.reload()
    } catch (cause) {
      push(cause instanceof Error ? cause.message : '操作失败', 'error')
    } finally {
      setRelearning(false)
    }
  }

  const onDelete = async () => {
    if (!document) return
    setDeleting(true)
    try {
      await api.documents.remove(document.id)
      push('文档已删除', 'success')
      navigate('/documents', { replace: true })
    } catch (cause) {
      push(cause instanceof Error ? cause.message : '删除失败', 'error')
      setDeleting(false)
    }
  }

  if (detail.error) {
    return (
      <>
        <PageHeader
          title="文档详情"
          breadcrumb={
            <Link to="/documents" className="hover:text-slate-600">
              知识文档
            </Link>
          }
        />
        <ErrorNote message={detail.error} onRetry={detail.reload} />
      </>
    )
  }

  if (!detail.data || !document) {
    return (
      <>
        <PageHeader title="文档详情" />
        <LoadingBlock />
      </>
    )
  }

  return (
    <>
      <PageHeader
        breadcrumb={
          <span className="inline-flex items-center gap-1">
            <Link to="/documents" className="hover:text-slate-600">
              知识文档
            </Link>
            <ArrowRightIcon className="size-3 text-slate-300" />
            <span className="text-slate-500">{truncate(document.title, 32)}</span>
          </span>
        }
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            {document.title}
            <StatusBadge status={document.status} />
          </span>
        }
        description={`${document.filename} · ${formatBytes(document.size)} · 更新于 ${formatDateTime(document.updatedAt)}`}
        actions={
          <>
            <Button
              variant="secondary"
              icon={<RefreshIcon className="size-4" />}
              loading={relearning}
              disabled={processing}
              onClick={() => void onRelearn()}
            >
              重新学习
            </Button>
            <Button
              variant="secondary"
              className="text-rose-600 hover:border-rose-200 hover:text-rose-700"
              icon={<TrashIcon className="size-4" />}
              onClick={() => setConfirmDelete(true)}
            >
              删除
            </Button>
          </>
        }
      />

      {document.status === 'failed' && document.error ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12.5px] leading-relaxed text-rose-700">
          <span className="font-medium">学习失败：</span>
          {document.error}
        </div>
      ) : null}

      {processing ? (
        <div className="mb-4 rounded-xl border border-indigo-200/70 bg-indigo-50/70 px-4 py-3">
          <div className="flex items-center justify-between text-[12.5px] font-medium text-indigo-800">
            <span className="flex items-center gap-2">
              <Spinner className="size-3.5" />
              正在学习中，页面会自动刷新
            </span>
            <span className="tabular-nums">{document.progress}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-indigo-100">
            <div
              className="h-full rounded-full bg-indigo-500 transition-all duration-700"
              style={{ width: `${Math.max(4, document.progress)}%` }}
            />
          </div>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader title="内容摘要" description="由模型阅读全文后生成，也是机器人回答时的背景知识。" />
            <div className="px-5 py-4">
              {document.summary ? (
                <p className="whitespace-pre-line text-[13px] leading-[1.75] text-slate-600">{document.summary}</p>
              ) : (
                <p className="text-[12.5px] text-slate-400">暂无摘要{document.status === 'ready' ? '' : '（学习完成后生成）'}。</p>
              )}
              {document.tags.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {document.tags.map((tag) => (
                    <Badge key={tag} tone="neutral">
                      #{tag}
                    </Badge>
                  ))}
                </div>
              ) : null}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center gap-1 border-b border-slate-100 px-3 py-2">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`focus-ring rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                    tab === item.id ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                  }`}
                >
                  {item.label}
                  {item.id === 'chapters' ? (
                    <span className="ml-1 opacity-60">{document.chapters.length}</span>
                  ) : item.id === 'chunks' ? (
                    <span className="ml-1 opacity-60">{document.chunkCount}</span>
                  ) : null}
                </button>
              ))}
            </div>

            {tab === 'chapters' ? (
              document.chapters.length === 0 ? (
                <EmptyState title="还没有章节" description="学习完成后，这里会按标题层级列出每一章的摘要。" />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {document.chapters.map((chapter) => {
                    const open = openChapter === chapter.index
                    return (
                      <li key={chapter.index}>
                        <button
                          type="button"
                          onClick={() => setOpenChapter(open ? null : chapter.index)}
                          className="focus-ring flex w-full items-center gap-2.5 px-4 py-3 text-left transition-colors hover:bg-slate-50/70"
                        >
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10.5px] font-semibold tabular-nums text-slate-500">
                            {chapter.index + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-slate-800">{chapter.title}</span>
                            <span className="text-[11px] text-slate-400">
                              H{chapter.level} · {formatNumber(chapter.charCount)} 字
                            </span>
                          </span>
                          <ChevronDownIcon
                            className={`size-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
                          />
                        </button>
                        {open ? (
                          <p className="whitespace-pre-line px-4 pb-4 pl-[46px] text-[12.5px] leading-[1.75] text-slate-500">
                            {chapter.summary || '（本章无摘要）'}
                          </p>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              )
            ) : null}

            {tab === 'chunks' ? (
              <div>
                {chunks.length === 0 && loadingMore ? (
                  <LoadingBlock label="加载分片…" />
                ) : chunks.length === 0 ? (
                  <EmptyState title="还没有分片" description="文档学习完成后会按章节切分为可检索的片段。" />
                ) : (
                  <>
                    <ul className="divide-y divide-slate-100">
                      {chunks.map((chunk) => (
                        <li key={chunk.id} className="px-4 py-3">
                          <div className="mb-1.5 flex items-center gap-2">
                            <Badge tone="brand">
                              #{chunk.chunkIndex + 1}
                              {chunk.heading ? ` · ${truncate(chunk.heading, 26)}` : ''}
                            </Badge>
                            <span className="text-[11px] text-slate-400">{chunk.tokens} tokens</span>
                          </div>
                          <p className="whitespace-pre-line text-[12.5px] leading-[1.7] text-slate-600">
                            {truncate(chunk.content, 420)}
                          </p>
                        </li>
                      ))}
                    </ul>
                    {chunks.length < chunkTotal ? (
                      <div className="border-t border-slate-100 p-3 text-center">
                        <Button size="sm" loading={loadingMore} onClick={() => void loadChunks(chunks.length)}>
                          加载更多（{chunks.length} / {chunkTotal}）
                        </Button>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            ) : null}

            {tab === 'jobs' ? <JobList jobs={detail.data.jobs} /> : null}
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="文档信息" />
            <dl className="divide-y divide-slate-50 px-5 py-1 text-[12.5px]">
              <Meta label="分类" value={document.category ?? '未分类'} />
              <Meta label="语言" value={document.language === 'en-US' ? 'English' : document.language ? '中文' : '—'} />
              <Meta label="页数" value={document.pageCount > 0 ? `${formatNumber(document.pageCount)} 页` : '—'} />
              <Meta label="字符数" value={formatNumber(document.charCount)} />
              <Meta label="章节" value={`${document.chapters.length} 章`} />
              <Meta label="分片" value={`${document.chunkCount} 个`} />
              <Meta label="文件大小" value={formatBytes(document.size)} />
              <Meta label="创建时间" value={formatDateTime(document.createdAt)} />
            </dl>
          </Card>

          <Card>
            <CardHeader title="原始文件" description="存储于对象存储，仅后台可访问。" />
            <div className="flex items-center gap-2.5 px-5 py-4">
              <span className="flex size-9 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                <FileIcon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-medium text-slate-700">{document.filename}</p>
                <p className="truncate font-mono text-[10.5px] text-slate-400">{document.storageKey}</p>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`删除《${document.title}》？`}
        description="文档原文、章节摘要与全部向量分片都会被移除，机器人将无法再引用它。此操作不可撤销。"
        confirmLabel="删除"
        danger
        loading={deleting}
        onConfirm={() => void onDelete()}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  )
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-slate-400">{label}</dt>
      <dd className="max-w-[65%] truncate text-right font-medium text-slate-700">{value}</dd>
    </div>
  )
}

function JobList({ jobs }: { jobs: IngestJob[] }) {
  if (jobs.length === 0) return <EmptyState title="还没有学习记录" />

  return (
    <ol className="px-4 py-3">
      {jobs.map((job, index) => (
        <li key={job.id} className="relative flex gap-3 pb-4 last:pb-0">
          {index < jobs.length - 1 ? (
            <span aria-hidden className="absolute left-[5px] top-3 h-full w-px bg-slate-100" />
          ) : null}
          <span
            className={`relative z-10 mt-1 size-[11px] shrink-0 rounded-full ring-4 ring-white ${
              job.status === 'failed' ? 'bg-rose-500' : job.status === 'done' ? 'bg-emerald-500' : 'bg-amber-400'
            }`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={JOB_TONE[job.status] ?? 'neutral'}>{job.status}</Badge>
              <span className="text-[11.5px] text-slate-400">{formatRelative(job.created_at)}</span>
              <span className="text-[11px] text-slate-300">·</span>
              <span className="text-[11px] text-slate-400">{job.progress}%</span>
            </div>
            <p className="mt-0.5 text-[12px] leading-relaxed text-slate-600">
              {job.error ?? job.message ?? '学习流程已启动'}
            </p>
          </div>
        </li>
      ))}
    </ol>
  )
}
