import { ChatIcon, RefreshIcon, RichText, SparklesIcon } from '@ai-chat/chat-ui'
import { useEffect, useState } from 'react'

import { api } from '../api/client'
import type { Conversation } from '../api/types'
import { PageHeader } from '../components/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { EmptyState, ErrorNote, LoadingBlock, Spinner } from '../components/ui/Feedback'
import { formatDateTime, formatRelative, truncate } from '../lib/format'
import { useAsync } from '../lib/useAsync'

const PAGE_SIZE = 15

export function ConversationsPage() {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string | null>(null)

  const list = useAsync((signal) => api.conversations.list({ page, pageSize: PAGE_SIZE }, signal), [page])

  // Auto-select the first conversation so the right pane is never dead.
  useEffect(() => {
    if (!selected && list.data?.items.length) setSelected(list.data.items[0].id)
  }, [list.data, selected])

  const detail = useAsync(
    (signal) => (selected ? api.conversations.detail(selected, signal) : Promise.resolve(null)),
    [selected],
  )

  const totalPages = Math.max(1, Math.ceil((list.data?.total ?? 0) / PAGE_SIZE))

  return (
    <>
      <PageHeader
        title="会话记录"
        description="访客与机器人的真实对话。可据此发现知识盲区，再补充文档。"
        actions={
          <Button
            variant="secondary"
            icon={<RefreshIcon className={`size-4 ${list.loading ? 'animate-spin' : ''}`} />}
            onClick={() => {
              list.reload()
              detail.reload()
            }}
          >
            刷新
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="flex max-h-[calc(100vh-220px)] min-h-[420px] flex-col overflow-hidden">
          <CardHeader title="会话列表" description={`共 ${list.data?.total ?? 0} 个会话`} />

          {list.error ? (
            <div className="p-3">
              <ErrorNote message={list.error} onRetry={list.reload} />
            </div>
          ) : list.loading && !list.data ? (
            <LoadingBlock />
          ) : list.data && list.data.items.length === 0 ? (
            <EmptyState
              icon={<ChatIcon className="size-5" />}
              title="还没有会话"
              description="在演示站或你自己的网站上打开机器人聊两句，这里就会出现记录。"
            />
          ) : (
            <>
              <ul className="scrollbar-slim flex-1 divide-y divide-slate-50 overflow-y-auto">
                {list.data?.items.map((conversation) => (
                  <ConversationRow
                    key={conversation.id}
                    conversation={conversation}
                    active={conversation.id === selected}
                    onClick={() => setSelected(conversation.id)}
                  />
                ))}
              </ul>

              {totalPages > 1 ? (
                <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2">
                  <Button size="sm" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
                    上一页
                  </Button>
                  <span className="text-[11px] text-slate-400">
                    {page} / {totalPages}
                  </span>
                  <Button size="sm" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>
                    下一页
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </Card>

        <Card className="flex max-h-[calc(100vh-220px)] min-h-[420px] flex-col overflow-hidden">
          {!selected ? (
            <EmptyState icon={<ChatIcon className="size-5" />} title="选择左侧任意会话" />
          ) : detail.loading && !detail.data ? (
            <LoadingBlock />
          ) : detail.error ? (
            <div className="p-4">
              <ErrorNote message={detail.error} onRetry={detail.reload} />
            </div>
          ) : detail.data ? (
            <>
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    对话详情
                    <Badge tone="neutral">{detail.data.conversation.locale === 'en-US' ? 'EN' : '中文'}</Badge>
                    <Badge tone="neutral">{detail.data.conversation.channel}</Badge>
                  </span>
                }
                description={`会话 ${detail.data.conversation.id} · 创建于 ${formatDateTime(detail.data.conversation.createdAt)}`}
                actions={
                  detail.data.conversation.messageCount !== detail.data.messages.length ? (
                    <span className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Spinner className="size-3" />
                      显示最近 {detail.data.messages.length} 条
                    </span>
                  ) : undefined
                }
              />

              <div className="scrollbar-slim flex-1 space-y-3.5 overflow-y-auto bg-slate-50/50 px-4 py-4">
                {detail.data.messages.map((message) =>
                  message.role === 'user' ? (
                    <div key={message.id} className="flex justify-end">
                      <div className="max-w-[76%]">
                        <p className="whitespace-pre-line rounded-2xl rounded-br-md bg-indigo-600 px-3.5 py-2.5 text-[13px] leading-relaxed text-white">
                          {message.content}
                        </p>
                        <p className="mt-1 text-right text-[10.5px] text-slate-400">{formatRelative(message.createdAt)}</p>
                      </div>
                    </div>
                  ) : (
                    <div key={message.id} className="flex gap-2.5">
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
                        <SparklesIcon className="size-3.5" />
                      </span>
                      <div className="min-w-0 max-w-[82%]">
                        <div className="rounded-2xl rounded-bl-md border border-slate-200/70 bg-white px-3.5 py-2.5 shadow-sm">
                          <div className="text-slate-700">
                            <RichText text={message.content} />
                          </div>
                          {message.citations.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2">
                              {message.citations.map((citation) => (
                                <span
                                  key={`${citation.index}-${citation.documentId}`}
                                  title={truncate(citation.snippet, 200)}
                                  className="inline-flex max-w-full items-center gap-1 rounded-md bg-slate-50 px-1.5 py-0.5 text-[10.5px] text-slate-500 ring-1 ring-inset ring-slate-200/70"
                                >
                                  <span className="flex size-3.5 items-center justify-center rounded bg-white text-[9px] font-semibold text-slate-500 ring-1 ring-slate-200">
                                    {citation.index}
                                  </span>
                                  <span className="truncate">
                                    {citation.documentTitle}
                                    {citation.chapterTitle ? ` · ${citation.chapterTitle}` : ''}
                                  </span>
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[10.5px] text-slate-400">{formatRelative(message.createdAt)}</p>
                      </div>
                    </div>
                  ),
                )}
              </div>
            </>
          ) : null}
        </Card>
      </div>
    </>
  )
}

function ConversationRow({
  conversation,
  active,
  onClick,
}: {
  conversation: Conversation
  active: boolean
  onClick: () => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={`focus-ring flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors ${
          active ? 'bg-indigo-50/70' : 'hover:bg-slate-50/80'
        }`}
      >
        <span
          className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg ${
            active ? 'bg-white text-indigo-600 shadow-sm' : 'bg-slate-100 text-slate-400'
          }`}
        >
          <ChatIcon className="size-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-slate-800">
            {conversation.locale === 'en-US' ? 'English' : '中文'}
            <span className="text-slate-300">·</span>
            <span className="font-normal text-slate-500">{conversation.messageCount} 条消息</span>
          </p>
          <p className="mt-0.5 truncate text-[11px] text-slate-400">
            {conversation.channel} · {formatRelative(conversation.updatedAt)}
          </p>
        </div>
      </button>
    </li>
  )
}
