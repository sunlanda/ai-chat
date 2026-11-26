import { AlertIcon, BookIcon, BoltIcon, LayersIcon, ShieldIcon, SparklesIcon } from '@ai-chat/chat-ui'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { useAuth } from '../auth/AuthContext'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Input'

const HIGHLIGHTS = [
  { icon: <LayersIcon className="size-4" />, title: '批量学习', text: 'PDF / Word / Markdown 一次上传，自动切章、分类与摘要' },
  { icon: <BoltIcon className="size-4" />, title: 'SSE 流式回答', text: '答案逐字返回并附带原文引用，可追溯到具体章节' },
  { icon: <ShieldIcon className="size-4" />, title: '多租户隔离', text: '每个租户独立密钥、独立向量命名空间与文件目录' },
]

export function LoginPage() {
  const { status, login } = useAuth()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const from = (location.state as { from?: string } | null)?.from ?? '/'

  if (status === 'authenticated') return <Navigate to={from} replace />

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError(null)
    try {
      await login(email.trim(), password)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '登录失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen bg-white">
      {/* Brand panel — hidden on small screens so the form gets full attention. */}
      <div className="relative hidden w-[46%] max-w-[620px] flex-col justify-between overflow-hidden bg-[#0b1020] p-10 lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-24 -top-20 size-[420px] rounded-full bg-indigo-600/25 blur-[90px]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 right-[-60px] size-[380px] rounded-full bg-violet-500/20 blur-[100px]"
        />

        <div className="relative flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 to-violet-500 text-white shadow-lg shadow-indigo-900/40">
            <BookIcon className="size-[18px]" />
          </span>
          <div>
            <p className="text-[13.5px] font-semibold tracking-tight text-white">RAG 智能客服</p>
            <p className="text-[11px] text-white/45">Knowledge Console</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-[30px] font-semibold leading-[1.25] tracking-tight text-white">
            把你的说明书
            <br />
            变成会答问题的客服
          </h1>
          <p className="mt-3 text-[13.5px] leading-relaxed text-white/55">
            上传文档，后台自动完成解析、切章、分类、向量化；前台只需引用一段 JS，就能在网站右下角拥有一个懂你业务的机器人。
          </p>

          <ul className="mt-8 space-y-4">
            {HIGHLIGHTS.map((item) => (
              <li key={item.title} className="flex gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/8 text-indigo-300 ring-1 ring-white/10">
                  {item.icon}
                </span>
                <div>
                  <p className="text-[13px] font-medium text-white/90">{item.title}</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-white/45">{item.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative flex items-center gap-1.5 text-[11.5px] text-white/35">
          <SparklesIcon className="size-3.5" />
          私有化部署 · 数据不出内网 · Apache-2.0
        </p>
      </div>

      {/* Form */}
      <div className="flex flex-1 items-center justify-center px-5 py-12">
        <div className="w-full max-w-[380px]">
          <div className="mb-7 lg:hidden">
            <span className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-600/25">
              <BookIcon className="size-[19px]" />
            </span>
            <h1 className="mt-4 text-[20px] font-semibold tracking-tight text-slate-900">知识库后台</h1>
          </div>

          <div className="hidden lg:block">
            <h2 className="text-[19px] font-semibold tracking-tight text-slate-900">登录控制台</h2>
            <p className="mt-1 text-[13px] text-slate-500">使用管理员邮箱与密码继续。</p>
          </div>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <Field label="邮箱">
              <Input
                type="email"
                name="email"
                autoComplete="username"
                required
                placeholder="admin@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>

            <Field label="密码">
              <Input
                type="password"
                name="password"
                autoComplete="current-password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12.5px] leading-relaxed text-rose-700"
              >
                <AlertIcon className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <Button type="submit" variant="primary" loading={submitting} className="w-full">
              {submitting ? '登录中…' : '登录'}
            </Button>
          </form>

          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-3">
            <p className="text-[11.5px] font-medium text-slate-600">默认演示账号</p>
            <p className="mt-1 font-mono text-[11.5px] leading-relaxed text-slate-500">
              admin@example.com / admin12345
            </p>
            <button
              type="button"
              onClick={() => {
                setEmail('admin@example.com')
                setPassword('admin12345')
              }}
              className="focus-ring mt-1.5 rounded-md text-[11.5px] font-medium text-indigo-600 hover:text-indigo-700"
            >
              一键填入
            </button>
            <p className="mt-1 text-[11px] text-slate-400">首次启动由 `npm run seed` 创建，可用 .env 覆盖。</p>
          </div>
        </div>
      </div>
    </div>
  )
}
