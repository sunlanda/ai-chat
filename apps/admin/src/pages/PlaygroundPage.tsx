import { ArrowUpIcon, RichText, SearchIcon, SparklesIcon, StopIcon } from '@ai-chat/chat-ui'
import { useCallback, useEffect, useRef, useState } from 'react'

import { api, streamPlaygroundChat } from '../api/client'
import type { Citation, RetrievedChunk } from '../api/types'
import { PageHeader } from '../components/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { EmptyState, ErrorNote, LoadingBlock } from '../components/ui/Feedback'
import { Input, Label, Textarea } from '../components/ui/Input'
import { formatScore, truncate } from '../lib/format'

type Mode = 'retrieve' | 'chat'

const SUGGESTIONS = ['耳机续航多久？', '怎么申请退货？', '支持哪些支付方式？', 'How long is the warranty?']

interface ChatTurn {
  id: number
  role: 'user' | 'assistant'
  content: string
  citations: Citation[]
  provider?: string
}

export function PlaygroundPage() {
  const [mode, setMode] = useState<Mode>('retrieve')

  return (
    <>
      <PageHeader
        title="检索调试台"
        description="用真实问题检验知识库。向量检索展示命中的分片与分数；对话调试展示访客最终看到的 SSE 流式回答。"
        actions={
          <div className="flex rounded-xl border border-slate-200 bg-white p-0.5">
            {(
              [
                { id: 'retrieve', label: '向量检索' },
                { id: 'chat', label: '对话调试' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={`focus-ring rounded-[10px] px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                  mode === item.id ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        }
      />

      {mode === 'retrieve' ? <RetrievePanel /> : <ChatPanel />}
    </>
  )
}

function RetrievePanel() {
  const [query, setQuery] = useState('')
  const [topK, setTopK] = useState(6)
  const [chunks, setChunks] = useState<RetrievedChunk[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const run = async (override?: string) => {
    const text = (override ?? query).trim()
    if (!text || loading) return
    setQuery(text)
    setLoading(true)
    setError(null)
    try {
      const result = await api.playground.retrieve(text, topK)
      setChunks(result.chunks)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '检索失败')
    } finally {
      setLoading(false)
    }
  }

  const best = chunks && chunks.length > 0 ? Math.max(...chunks.map((chunk) => chunk.score)) : 1

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card className="h-fit lg:col-span-1">
        <CardHeader title="查询" description="与前台完全相同的检索链路：embedding → 向量库 → 分数过滤。" />
        <div className="space-y-4 p-4">
          <div>
            <Label hint={`${topK} 条`}>问题</Label>
            <Textarea
              rows={3}
              value={query}
              placeholder="例如：耳机续航多久？"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') void run()
              }}
            />
          </div>

          <div>
            <Label>召回数量</Label>
            <input
              type="range"
              min={1}
              max={20}
              value={topK}
              onChange={(event) => setTopK(Number(event.target.value))}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-indigo-600"
            />
          </div>

          <Button variant="primary" className="w-full" loading={loading} onClick={() => void run()} icon={<SearchIcon className="size-4" />}>
            检索
          </Button>

          <div>
            <p className="mb-1.5 text-[11.5px] text-slate-400">试试这些</p>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => void run(item)}
                  className="focus-ring rounded-full border border-slate-200 px-2.5 py-1 text-[11.5px] text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-700"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <div className="lg:col-span-2">
        {error ? <ErrorNote message={error} onRetry={() => void run()} /> : null}

        {loading ? (
          <Card>
            <LoadingBlock label="正在检索…" />
          </Card>
        ) : chunks === null ? (
          <Card>
            <EmptyState
              icon={<SearchIcon className="size-5" />}
              title="输入一个问题开始检索"
              description="左侧输入问题后，这里会列出命中的分片、所属章节以及相似度分数。"
            />
          </Card>
        ) : chunks.length === 0 ? (
          <Card>
            <EmptyState title="没有命中任何分片" description="检查文档是否已完成学习，或换一种问法。" />
          </Card>
        ) : (
          <ul className="space-y-3">
            {chunks.map((chunk, index) => (
              <li key={chunk.chunkId}>
                <Card className="overflow-hidden">
                  <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2.5">
                    <span className="flex size-5 items-center justify-center rounded-md bg-slate-900 text-[10.5px] font-semibold text-white">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-slate-800">
                      {chunk.documentTitle}
                      {chunk.chapterTitle ? <span className="text-slate-400"> · {chunk.chapterTitle}</span> : null}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="h-1 w-16 overflow-hidden rounded-full bg-slate-100">
                        <span
                          className="block h-full rounded-full bg-indigo-500"
                          style={{ width: `${Math.max(4, Math.round((chunk.score / (best || 1)) * 100))}%` }}
                        />
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500">{formatScore(chunk.score)}</span>
                    </div>
                  </div>
                  <p className="whitespace-pre-line px-4 py-3 text-[12.5px] leading-[1.75] text-slate-600">
                    {truncate(chunk.content, 520)}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function ChatPanel() {
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const seq = useRef(0)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const node = scrollRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [turns])

  useEffect(() => () => abortRef.current?.abort(), [])

  const send = useCallback(
    async (text: string) => {
      const message = text.trim()
      if (!message || streaming) return

      const history = turns
        .filter((turn) => turn.content.trim().length > 0)
        .slice(-8)
        .map((turn) => ({ role: turn.role, content: turn.content }))

      const userTurn: ChatTurn = { id: ++seq.current, role: 'user', content: message, citations: [] }
      const assistantId = ++seq.current
      const assistantTurn: ChatTurn = { id: assistantId, role: 'assistant', content: '', citations: [] }

      setTurns((current) => [...current, userTurn, assistantTurn])
      setInput('')
      setError(null)
      setStreaming(true)

      const controller = new AbortController()
      abortRef.current = controller

      const patch = (updater: (turn: ChatTurn) => ChatTurn) => {
        setTurns((current) => current.map((turn) => (turn.id === assistantId ? updater(turn) : turn)))
      }

      try {
        await streamPlaygroundChat(
          { message, locale: 'zh-CN', history },
          {
            onMeta: (meta) => patch((turn) => ({ ...turn, provider: meta.provider })),
            onCitations: (items) => patch((turn) => ({ ...turn, citations: items })),
            onDelta: (delta) => patch((turn) => ({ ...turn, content: turn.content + delta })),
            onError: (message) => setError(message),
          },
          controller.signal,
        )
      } catch (cause) {
        if ((cause as Error).name !== 'AbortError') {
          setError(cause instanceof Error ? cause.message : '对话失败')
        }
      } finally {
        setStreaming(false)
        abortRef.current = null
      }
    },
    [streaming, turns],
  )

  return (
    <Card className="flex h-[calc(100vh-220px)] min-h-[460px] flex-col overflow-hidden">
      <CardHeader
        title="对话调试"
        description="和访客看到的一模一样：SSE 逐字返回 + 引用来源。"
        actions={
          turns.length > 0 ? (
            <Button size="sm" variant="ghost" onClick={() => setTurns([])}>
              清空
            </Button>
          ) : null
        }
      />

      <div ref={scrollRef} className="scrollbar-slim flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {turns.length === 0 ? (
          <EmptyState
            icon={<SparklesIcon className="size-5" />}
            title="问点什么吧"
            description="这里走的正是 /api/playground/chat，与 /api/public/chat 使用同一条 RAG 管线。"
          />
        ) : (
          turns.map((turn) =>
            turn.role === 'user' ? (
              <div key={turn.id} className="flex justify-end">
                <p className="max-w-[76%] rounded-2xl rounded-br-md bg-indigo-600 px-3.5 py-2.5 text-[13px] leading-relaxed text-white">
                  {turn.content}
                </p>
              </div>
            ) : (
              <div key={turn.id} className="flex gap-2.5">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
                  <SparklesIcon className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  {turn.content ? (
                    <div className="text-slate-700">
                      <RichText text={turn.content} showCaret={streaming && turn.id === turns[turns.length - 1]?.id} />
                    </div>
                  ) : (
                    <p className="flex items-center gap-1 py-1.5">
                      {[0, 1, 2].map((dot) => (
                        <span
                          key={dot}
                          className="size-1.5 animate-bounce rounded-full bg-slate-300"
                          style={{ animationDelay: `${dot * 120}ms` }}
                        />
                      ))}
                    </p>
                  )}

                  {turn.citations.length > 0 ? (
                    <div className="mt-2 space-y-1">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">引用来源</p>
                      {turn.citations.map((citation) => (
                        <div
                          key={`${citation.index}-${citation.documentId}`}
                          className="rounded-lg border border-slate-100 bg-slate-50/80 px-2.5 py-1.5"
                        >
                          <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-slate-600">
                            <span className="flex size-4 items-center justify-center rounded bg-white text-[9.5px] text-slate-500 ring-1 ring-slate-200">
                              {citation.index}
                            </span>
                            {citation.documentTitle}
                            {citation.chapterTitle ? <span className="text-slate-400">· {citation.chapterTitle}</span> : null}
                          </p>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                            {truncate(citation.snippet, 140)}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {turn.provider ? (
                    <div className="mt-1.5">
                      <Badge tone={turn.provider === 'llm' ? 'brand' : 'warning'}>
                        {turn.provider === 'llm' ? 'LLM 生成' : '抽取式回答（未配置模型）'}
                      </Badge>
                    </div>
                  ) : null}
                </div>
              </div>
            ),
          )
        )}
      </div>

      {error ? (
        <div className="border-t border-rose-100 bg-rose-50 px-4 py-2 text-[12px] text-rose-700">{error}</div>
      ) : null}

      <div className="border-t border-slate-100 p-3">
        <div className="flex items-end gap-2">
          <Input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                void send(input)
              }
            }}
            placeholder="输入问题，Enter 发送"
            className="flex-1"
            disabled={streaming}
          />
          {streaming ? (
            <Button variant="secondary" icon={<StopIcon className="size-4" />} onClick={() => abortRef.current?.abort()}>
              停止
            </Button>
          ) : (
            <Button variant="primary" icon={<ArrowUpIcon className="size-4" />} onClick={() => void send(input)} disabled={!input.trim()}>
              发送
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}
