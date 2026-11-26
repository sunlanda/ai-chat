import { FileIcon, RefreshIcon, SearchIcon, TrashIcon } from '@ai-chat/chat-ui'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { api } from '../api/client'
import type { DocumentStatus, KnowledgeDocument } from '../api/types'
import { PageHeader } from '../components/PageHeader'
import { UploadPanel } from '../components/documents/UploadPanel'
import { Badge, StatusBadge, isProcessing } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState, ErrorNote, LoadingBlock } from '../components/ui/Feedback'
import { Input, Select } from '../components/ui/Input'
import { useToast } from '../components/ui/Toast'
import { formatBytes, formatRelative } from '../lib/format'
import { useAsync, usePolling } from '../lib/useAsync'

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: '全部状态' },
  { value: 'ready', label: '已学习' },
  { value: 'processing', label: '学习中的文档' },
  { value: 'failed', label: '学习失败' },
]

const PAGE_SIZE = 10

/** `processing` is a pseudo-filter covering the five transient states. */
const matchesStatus = (doc: KnowledgeDocument, filter: string): boolean => {
  if (!filter) return true
  if (filter === 'processing') return isProcessing(doc.status)
  return doc.status === (filter as DocumentStatus)
}

export function DocumentsPage() {
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [pendingDelete, setPendingDelete] = useState<KnowledgeDocument | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [relearning, setRelearning] = useState<string | null>(null)

  const { push } = useToast()
  const navigate = useNavigate()

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 260)
    return () => clearTimeout(timer)
  }, [query])

  useEffect(() => {
    setPage(1)
  }, [debounced, status])

  const list = useAsync(
    (signal) => api.documents.list({ page, pageSize: PAGE_SIZE, q: debounced || undefined }, signal),
    [page, debounced],
  )

  const items = list.data?.items ?? []
  const visible = items.filter((doc) => matchesStatus(doc, status))
  const anyProcessing = items.some((doc) => isProcessing(doc.status))

  usePolling(() => list.reload(), anyProcessing ? 3000 : 0)

  const totalPages = Math.max(1, Math.ceil((list.data?.total ?? 0) / PAGE_SIZE))

  const onDelete = async () => {
    if (!pendingDelete) return
    setDeleting(true)
    try {
      await api.documents.remove(pendingDelete.id)
      push(`已删除《${pendingDelete.title}》`, 'success')
      setPendingDelete(null)
      list.reload()
    } catch (cause) {
      push(cause instanceof Error ? cause.message : '删除失败', 'error')
    } finally {
      setDeleting(false)
    }
  }

  const onRelearn = async (doc: KnowledgeDocument) => {
    setRelearning(doc.id)
    try {
      await api.documents.relearn(doc.id)
      push(`《${doc.title}》已重新进入学习队列`, 'success')
      list.reload()
    } catch (cause) {
      push(cause instanceof Error ? cause.message : '重新学习失败', 'error')
    } finally {
      setRelearning(null)
    }
  }

  return (
    <>
      <PageHeader
        title="知识文档"
        description="上传产品手册、FAQ、操作说明。后台会自动解析、切章、分类摘要并写入向量库。"
        actions={
          <Button
            variant="secondary"
            icon={<RefreshIcon className={`size-4 ${list.loading ? 'animate-spin' : ''}`} />}
            onClick={list.reload}
          >
            刷新
          </Button>
        }
      />

      <UploadPanel
        onUploaded={() => {
          setPage(1)
          list.reload()
        }}
      />

      <Card className="mt-5 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
          <div className="relative min-w-[180px] flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索标题、文件名或分类"
              className="pl-9"
            />
          </div>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} className="w-[148px]">
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <span className="ml-auto hidden text-[11.5px] text-slate-400 sm:block">
            共 {list.data?.total ?? 0} 份文档
          </span>
        </div>

        {list.error ? (
          <div className="p-4">
            <ErrorNote message={list.error} onRetry={list.reload} />
          </div>
        ) : list.loading && !list.data ? (
          <LoadingBlock />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<FileIcon className="size-5" />}
            title={debounced || status ? '没有匹配的文档' : '还没有上传任何文档'}
            description={debounced || status ? '换个关键词或清空筛选条件试试。' : '拖拽 PDF / Word 文件到上方区域即可开始学习。'}
            action={
              debounced || status ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setQuery('')
                    setStatus('')
                  }}
                >
                  清空筛选
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[11.5px] font-medium uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5 font-medium">文档</th>
                  <th className="px-3 py-2.5 font-medium">分类</th>
                  <th className="px-3 py-2.5 font-medium">学习状态</th>
                  <th className="px-3 py-2.5 text-right font-medium">章节 / 分片</th>
                  <th className="px-3 py-2.5 font-medium">更新时间</th>
                  <th className="px-4 py-2.5 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((doc) => (
                  <tr
                    key={doc.id}
                    className="group cursor-pointer border-b border-slate-50 transition-colors last:border-0 hover:bg-slate-50/70"
                    onClick={() => navigate(`/documents/${doc.id}`)}
                  >
                    <td className="max-w-[300px] px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400 group-hover:bg-white group-hover:shadow-sm">
                          <FileIcon className="size-[15px]" />
                        </span>
                        <div className="min-w-0">
                          <Link
                            to={`/documents/${doc.id}`}
                            onClick={(event) => event.stopPropagation()}
                            className="focus-ring block truncate text-[13px] font-medium text-slate-800 hover:text-indigo-600"
                          >
                            {doc.title}
                          </Link>
                          <p className="truncate text-[11px] text-slate-400">
                            {doc.filename} · {formatBytes(doc.size)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      {doc.category ? <Badge tone="neutral">{doc.category}</Badge> : <span className="text-[12px] text-slate-300">—</span>}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={doc.status} />
                        {isProcessing(doc.status) ? (
                          <span className="h-1 w-12 overflow-hidden rounded-full bg-slate-100">
                            <span
                              className="block h-full rounded-full bg-indigo-500 transition-all duration-500"
                              style={{ width: `${Math.max(6, doc.progress)}%` }}
                            />
                          </span>
                        ) : null}
                      </div>
                      {doc.error ? (
                        <p className="mt-1 max-w-[220px] truncate text-[11px] text-rose-500" title={doc.error}>
                          {doc.error}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-right text-[12.5px] tabular-nums text-slate-600">
                      {doc.chapters.length} / {doc.chunkCount}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] text-slate-500">{formatRelative(doc.updatedAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-0.5" onClick={(event) => event.stopPropagation()}>
                        <Button
                          variant="ghost"
                          size="sm"
                          title="重新学习"
                          aria-label="重新学习"
                          loading={relearning === doc.id}
                          disabled={isProcessing(doc.status)}
                          onClick={() => void onRelearn(doc)}
                          icon={<RefreshIcon className="size-3.5" />}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          title="删除"
                          aria-label="删除"
                          className="hover:text-rose-600"
                          onClick={() => setPendingDelete(doc)}
                          icon={<TrashIcon className="size-3.5" />}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5">
            <span className="text-[11.5px] text-slate-400">
              第 {page} / {totalPages} 页
            </span>
            <div className="flex gap-1.5">
              <Button size="sm" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
                上一页
              </Button>
              <Button size="sm" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>
                下一页
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`删除《${pendingDelete?.title ?? ''}》？`}
        description="文档原文、章节摘要与全部向量分片都会被移除，机器人将无法再引用它。此操作不可撤销。"
        confirmLabel="删除"
        danger
        loading={deleting}
        onConfirm={() => void onDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  )
}
