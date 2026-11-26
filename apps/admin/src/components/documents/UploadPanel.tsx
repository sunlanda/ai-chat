import { AlertIcon, CloseIcon, FileIcon, UploadIcon } from '@ai-chat/chat-ui'
import { useCallback, useRef, useState } from 'react'
import type { DragEvent } from 'react'

import { api } from '../../api/client'
import { useToast } from '../ui/Toast'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { formatBytes } from '../../lib/format'

const ACCEPT = '.pdf,.docx,.doc,.md,.markdown,.txt'
const MAX_FILES = 20
const MAX_BYTES = 30 * 1024 * 1024

const ALLOWED = /\.(pdf|docx?|md|markdown|txt)$/i

interface Rejected {
  name: string
  reason: string
}

/** Client-side pre-flight so users get instant feedback instead of a 415 later. */
function screen(files: File[]): { accepted: File[]; rejected: Rejected[] } {
  const accepted: File[] = []
  const rejected: Rejected[] = []
  for (const file of files) {
    if (!ALLOWED.test(file.name)) {
      rejected.push({ name: file.name, reason: '格式不支持（仅 PDF / Word / Markdown / TXT）' })
    } else if (file.size > MAX_BYTES) {
      rejected.push({ name: file.name, reason: `超过 ${formatBytes(MAX_BYTES)} 上限` })
    } else {
      accepted.push(file)
    }
  }
  if (accepted.length > MAX_FILES) {
    rejected.push(
      ...accepted.splice(MAX_FILES).map((file) => ({ name: file.name, reason: `单批最多 ${MAX_FILES} 个文件` })),
    )
  }
  return { accepted, rejected }
}

export function UploadPanel({ onUploaded }: { onUploaded: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [queue, setQueue] = useState<File[]>([])
  const [rejected, setRejected] = useState<Rejected[]>([])
  const { push } = useToast()

  const submit = useCallback(
    async (files: File[]) => {
      if (files.length === 0 || busy) return
      setBusy(true)
      setQueue(files)
      setRejected([])
      try {
        const result = await api.documents.upload(files)
        push(`${result.documents.length} 份文档已进入学习队列`, 'success')
        onUploaded()
      } catch (cause) {
        push(cause instanceof Error ? cause.message : '上传失败', 'error')
      } finally {
        setBusy(false)
        setQueue([])
        if (inputRef.current) inputRef.current.value = ''
      }
    },
    [busy, onUploaded, push],
  )

  const handleFiles = useCallback(
    (files: File[]) => {
      const { accepted, rejected: bad } = screen(files)
      setRejected(bad)
      if (bad.length > 0) push(`${bad.length} 个文件被跳过`, 'error')
      void submit(accepted)
    },
    [push, submit],
  )

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    handleFiles(Array.from(event.dataTransfer.files))
  }

  return (
    <div>
      <div
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => !busy && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click()
        }}
        className={`focus-ring flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-9 text-center transition-colors ${
          dragging
            ? 'border-indigo-400 bg-indigo-50/60'
            : 'border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-indigo-50/30'
        } ${busy ? 'pointer-events-none opacity-70' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          onChange={(event) => handleFiles(Array.from(event.target.files ?? []))}
        />

        <span
          className={`flex size-11 items-center justify-center rounded-2xl transition-colors ${
            dragging ? 'bg-indigo-600 text-white' : 'bg-white text-indigo-500 shadow-sm'
          }`}
        >
          {busy ? (
            <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : (
            <UploadIcon className="size-5" />
          )}
        </span>

        <p className="mt-3 text-[13.5px] font-medium text-slate-800">
          {busy ? `正在上传 ${queue.length} 个文件…` : dragging ? '松开鼠标开始上传' : '拖拽文件到此处，或点击选择'}
        </p>
        <p className="mt-1 text-[11.5px] text-slate-400">
          支持 PDF / Word / Markdown / TXT · 单个 ≤ {formatBytes(MAX_BYTES)} · 单批 ≤ {MAX_FILES} 个
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          <Badge tone="brand">自动切章</Badge>
          <Badge tone="brand">分类总结</Badge>
          <Badge tone="brand">向量化入库</Badge>
        </div>
      </div>

      {busy ? (
        <ul className="mt-3 space-y-1.5">
          {queue.map((file) => (
            <li
              key={file.name}
              className="flex items-center gap-2 rounded-lg border border-slate-100 bg-white px-3 py-2 text-[12px] text-slate-600"
            >
              <FileIcon className="size-3.5 shrink-0 text-slate-400" />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <span className="shrink-0 text-[11px] text-slate-400">{formatBytes(file.size)}</span>
              <span className="size-3 shrink-0 animate-spin rounded-full border-2 border-indigo-300 border-t-indigo-600" />
            </li>
          ))}
        </ul>
      ) : null}

      {rejected.length > 0 ? (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-[12px] font-medium text-amber-800">
              <AlertIcon className="size-3.5" />
              以下文件未被接受
            </p>
            <Button variant="ghost" size="sm" onClick={() => setRejected([])} icon={<CloseIcon className="size-3" />}>
              忽略
            </Button>
          </div>
          <ul className="mt-1.5 space-y-1">
            {rejected.map((item) => (
              <li key={`${item.name}-${item.reason}`} className="flex items-start gap-1.5 text-[11.5px] text-amber-800/80">
                <span className="mt-1 size-1 shrink-0 rounded-full bg-amber-500" />
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                <span className="shrink-0 text-amber-700/70">{item.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
