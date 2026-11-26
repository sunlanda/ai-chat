import { AlertIcon, BookIcon, CheckIcon, RefreshIcon, ShieldIcon } from '@ai-chat/chat-ui'
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import { api } from '../api/client'
import type { Locale, TenantSettings } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { PageHeader } from '../components/PageHeader'
import { WidgetPreview } from '../components/settings/WidgetPreview'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { CopyButton } from '../components/ui/CopyButton'
import { ErrorNote, LoadingBlock } from '../components/ui/Feedback'
import { Field, Input, Label, Select, Textarea } from '../components/ui/Input'
import { useToast } from '../components/ui/Toast'
import { useAsync } from '../lib/useAsync'

const COLOR_PRESETS = ['#4f46e5', '#7c3aed', '#0284c7', '#0d9488', '#059669', '#d97706', '#e11d48', '#0f172a']
const MAX_REPLIES = 6

const LOCALES: { value: Locale; label: string }[] = [
  { value: 'zh-CN', label: '简体中文' },
  { value: 'en-US', label: 'English' },
]

const editable = (settings: TenantSettings) => ({
  botName: settings.botName,
  subtitle: settings.subtitle,
  themeColor: settings.themeColor,
  defaultLocale: settings.defaultLocale,
  systemPrompt: settings.systemPrompt ?? '',
  greeting: settings.greeting,
  quickReplies: settings.quickReplies,
})

export function SettingsPage() {
  const { settings, setSettings, refresh } = useAuth()
  const { push } = useToast()

  const remote = useAsync((signal) => api.settings.get(signal), [])
  const [form, setForm] = useState<TenantSettings | null>(settings)
  const [baseline, setBaseline] = useState<string>('')
  const [saving, setSaving] = useState(false)
  const [previewLocale, setPreviewLocale] = useState<Locale>('zh-CN')
  const [revealSecret, setRevealSecret] = useState(false)
  const [confirmRotate, setConfirmRotate] = useState(false)
  const [rotating, setRotating] = useState(false)

  useEffect(() => {
    if (!remote.data) return
    setForm(remote.data.settings)
    setBaseline(JSON.stringify(editable(remote.data.settings)))
    setPreviewLocale(remote.data.settings.defaultLocale)
  }, [remote.data])

  const dirty = useMemo(() => (form ? JSON.stringify(editable(form)) !== baseline : false), [form, baseline])

  const patch = (next: Partial<TenantSettings>) => setForm((current) => (current ? { ...current, ...next } : current))

  const setGreeting = (locale: Locale, value: string) =>
    setForm((current) => (current ? { ...current, greeting: { ...current.greeting, [locale]: value } } : current))

  const setQuickReplies = (locale: Locale, items: string[]) =>
    setForm((current) => (current ? { ...current, quickReplies: { ...current.quickReplies, [locale]: items } } : current))

  const onSave = async () => {
    if (!form) return
    setSaving(true)
    try {
      const result = await api.settings.update({
        botName: form.botName,
        subtitle: form.subtitle,
        themeColor: form.themeColor,
        defaultLocale: form.defaultLocale,
        systemPrompt: form.systemPrompt?.trim() ? form.systemPrompt : null,
        greeting: form.greeting,
        quickReplies: form.quickReplies,
      })
      setSettings(result.settings)
      setForm(result.settings)
      setBaseline(JSON.stringify(editable(result.settings)))
      push('已保存，前台刷新后立即生效', 'success')
    } catch (cause) {
      push(cause instanceof Error ? cause.message : '保存失败', 'error')
    } finally {
      setSaving(false)
    }
  }

  const onRotate = async () => {
    setRotating(true)
    try {
      await api.settings.rotateKeys()
      push('密钥已轮换，记得更新已部署的嵌入代码', 'success')
      setConfirmRotate(false)
      remote.reload()
      void refresh({ silent: true })
    } catch (cause) {
      push(cause instanceof Error ? cause.message : '轮换失败', 'error')
    } finally {
      setRotating(false)
    }
  }

  if (remote.error) {
    return (
      <>
        <PageHeader title="外观与接入" />
        <ErrorNote message={remote.error} onRetry={remote.reload} />
      </>
    )
  }

  if (!remote.data || !form) {
    return (
      <>
        <PageHeader title="外观与接入" />
        <LoadingBlock />
      </>
    )
  }

  const { tenant, embed } = remote.data
  const maskedSecret = revealSecret ? tenant.secretKey : `${tenant.secretKey.slice(0, 12)}${'•'.repeat(10)}`

  return (
    <>
      <PageHeader
        title="外观与接入"
        description="调整机器人名称、主题色与欢迎语，然后把一段 script 贴到你的网站即可上线。"
        actions={
          <>
            <Button
              variant="secondary"
              disabled={!dirty}
              onClick={() => {
                setForm(remote.data!.settings)
              }}
            >
              撤销
            </Button>
            <Button variant="primary" disabled={!dirty} loading={saving} onClick={() => void onSave()}>
              保存更改
            </Button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="品牌形象" description="显示在聊天窗口顶部，也是访客对机器人的第一印象。" />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="机器人名称" hint={`${form.botName.length}/40`}>
                <Input
                  value={form.botName}
                  maxLength={40}
                  placeholder="Aurora 智能客服"
                  onChange={(event) => patch({ botName: event.target.value })}
                />
              </Field>
              <Field label="副标题" hint={`${form.subtitle.length}/80`}>
                <Input
                  value={form.subtitle}
                  maxLength={80}
                  placeholder="通常几分钟内回复"
                  onChange={(event) => patch({ subtitle: event.target.value })}
                />
              </Field>

              <Field label="主题色" description="按钮、气泡与头像都用这个颜色派生。" className="sm:col-span-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(form.themeColor) ? form.themeColor : '#4f46e5'}
                    onChange={(event) => patch({ themeColor: event.target.value })}
                    aria-label="选择主题色"
                    className="size-10 shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-white p-1"
                  />
                  <Input
                    value={form.themeColor}
                    onChange={(event) => patch({ themeColor: event.target.value.trim() })}
                    className="w-[104px] font-mono text-[12.5px]"
                    maxLength={7}
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_PRESETS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={color}
                        onClick={() => patch({ themeColor: color })}
                        className={`focus-ring size-6 rounded-lg ring-1 transition-transform hover:scale-110 ${
                          form.themeColor.toLowerCase() === color ? 'ring-2 ring-slate-900 ring-offset-1' : 'ring-slate-200'
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>
              </Field>

              <Field label="默认语言" description="首次打开时的界面语言，访客可手动切换。">
                <Select
                  value={form.defaultLocale}
                  onChange={(event) => {
                    const value = event.target.value as Locale
                    patch({ defaultLocale: value })
                    setPreviewLocale(value)
                  }}
                >
                  {LOCALES.map((locale) => (
                    <option key={locale.value} value={locale.value}>
                      {locale.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader title="欢迎语与快捷问题" description="按语言分别配置。快捷问题会显示在欢迎语下方，最多 6 条。" />
            <div className="grid gap-5 p-5 sm:grid-cols-2">
              {LOCALES.map((locale) => (
                <div key={locale.value} className="space-y-4">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12px] font-semibold text-slate-700">{locale.label}</span>
                    <Badge tone="neutral">{locale.value}</Badge>
                  </div>

                  <Field label="欢迎语">
                    <Textarea
                      rows={4}
                      value={form.greeting[locale.value] ?? ''}
                      maxLength={600}
                      placeholder="你好，我是 Aurora 智能客服，可以帮你查产品参数、售后政策与订单问题。"
                      onChange={(event) => setGreeting(locale.value, event.target.value)}
                    />
                  </Field>

                  <div>
                    <Label hint={`${(form.quickReplies[locale.value] ?? []).length}/${MAX_REPLIES}`}>快捷问题</Label>
                    <QuickReplyEditor
                      items={form.quickReplies[locale.value] ?? []}
                      onChange={(items) => setQuickReplies(locale.value, items)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="系统提示词"
              description="覆盖默认的客服人格与回答约束。留空则使用内置提示词（强制基于知识库回答并标注引用）。"
            />
            <div className="p-5">
              <Textarea
                rows={5}
                value={form.systemPrompt ?? ''}
                maxLength={2000}
                placeholder={'你是一名专业、耐心的客服。只回答与产品、订单、售后相关的问题；\n不知道就直说并建议联系人工客服。'}
                onChange={(event) => patch({ systemPrompt: event.target.value })}
              />
            </div>
          </Card>

          <Card>
            <CardHeader
              title="接入代码"
              description="复制后放进任意页面的 </body> 之前。保持 defer，脚本会在 DOM 就绪后自动挂载。"
              actions={<CopyButton value={embed.snippet} label="复制" />}
            />
            <div className="p-5 pt-4">
              <pre className="scrollbar-slim overflow-x-auto whitespace-pre-wrap break-all rounded-xl bg-slate-900 px-3.5 py-3 text-[11.5px] leading-relaxed text-slate-200">
                <code>{embed.snippet}</code>
              </pre>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <KeyRow label="租户公钥 (data-tenant)" value={tenant.publicKey} />
                <KeyRow
                  label="私钥 (仅服务端使用)"
                  value={maskedSecret}
                  action={
                    <button
                      type="button"
                      onClick={() => setRevealSecret((value) => !value)}
                      className="focus-ring rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-slate-500 hover:text-slate-800"
                    >
                      {revealSecret ? '隐藏' : '显示'}
                    </button>
                  }
                />
              </div>

              <div className="mt-3 flex flex-wrap items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11.5px] leading-relaxed text-amber-800">
                <AlertIcon className="mt-0.5 size-3.5 shrink-0" />
                <p className="min-w-0 flex-1">
                  私钥只用于服务端调用 <code className="font-mono">/api/v1/ask</code>，切勿写进前端页面。
                  <button
                    type="button"
                    onClick={() => setConfirmRotate(true)}
                    className="focus-ring ml-1 rounded font-medium underline decoration-amber-400 underline-offset-2 hover:text-amber-900"
                  >
                    轮换密钥
                  </button>
                </p>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3 text-[11.5px] text-slate-400">
                <a
                  href="/"
                  target="_blank"
                  rel="noreferrer"
                  className="focus-ring rounded font-medium text-indigo-600 hover:text-indigo-700"
                >
                  在演示站体验 ↗
                </a>
                <span>·</span>
                <span className="font-mono">{embed.scriptUrl}</span>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-5 lg:sticky lg:top-6 lg:h-fit">
          <Card>
            <CardHeader
              title="实时预览"
              actions={
                <div className="flex rounded-lg border border-slate-200 p-0.5">
                  {LOCALES.map((locale) => (
                    <button
                      key={locale.value}
                      type="button"
                      onClick={() => setPreviewLocale(locale.value)}
                      className={`focus-ring rounded-md px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                        previewLocale === locale.value ? 'bg-slate-900 text-white' : 'text-slate-500'
                      }`}
                    >
                      {locale.value === 'zh-CN' ? '中' : 'EN'}
                    </button>
                  ))}
                </div>
              }
            />
            <div className="bg-slate-50/60 px-4 py-5">
              <WidgetPreview settings={form} locale={previewLocale} />
            </div>
            {dirty ? (
              <p className="border-t border-amber-100 bg-amber-50/70 px-4 py-2 text-[11.5px] text-amber-700">
                预览为未保存的更改
              </p>
            ) : null}
          </Card>

          <Card>
            <CardHeader title="上线检查" />
            <ul className="space-y-2 p-4 text-[12px]">
              <ChecklistItem ok={(remote.data.stats.ready ?? 0) > 0}>
                至少 1 份文档已完成学习（当前 {remote.data.stats.ready} 份）
              </ChecklistItem>
              <ChecklistItem ok={remote.data.stats.chunks > 0}>知识库已有可检索分片（{remote.data.stats.chunks} 个）</ChecklistItem>
              <ChecklistItem ok={Boolean(form.greeting['zh-CN'] || form.greeting['en-US'])}>已配置欢迎语</ChecklistItem>
              <ChecklistItem ok={Boolean(form.botName)}>已设置机器人名称</ChecklistItem>
            </ul>
            <div className="border-t border-slate-100 px-4 py-3">
              <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <BookIcon className="size-3.5" />
                租户：{tenant.name} · {tenant.slug}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                <ShieldIcon className="size-3.5" />
                数据隔离：独立向量命名空间 + 独立文件目录
              </p>
            </div>
          </Card>
        </div>
      </div>

      {/* Sticky save bar — only when there are unsaved edits */}
      {dirty ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur">
          <div className="mx-auto flex max-w-[1180px] items-center justify-between gap-3">
            <p className="text-[12.5px] text-slate-500">有未保存的更改</p>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setForm(remote.data!.settings)}>
                撤销
              </Button>
              <Button size="sm" variant="primary" loading={saving} onClick={() => void onSave()} icon={<CheckIcon className="size-3.5" />}>
                保存
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmRotate}
        title="轮换 API 密钥？"
        description="旧的公钥会立即失效。所有已部署的网站必须更新嵌入代码里的 data-tenant，否则机器人会报错。"
        confirmLabel="确认轮换"
        danger
        loading={rotating}
        onConfirm={() => void onRotate()}
        onCancel={() => setConfirmRotate(false)}
      />
    </>
  )
}

function KeyRow({ label, value, action }: { label: string; value: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500">{label}</span>
        {action}
      </div>
      <div className="mt-0.5 flex items-center gap-1">
        <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-slate-700">{value}</code>
        <CopyButton value={value} compact label="复制" />
      </div>
    </div>
  )
}

function ChecklistItem({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <span
        className={`mt-[3px] flex size-4 shrink-0 items-center justify-center rounded-full ${
          ok ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400'
        }`}
      >
        {ok ? <CheckIcon className="size-2.5" /> : <RefreshIcon className="size-2.5" />}
      </span>
      <span className="leading-relaxed text-slate-600">{children}</span>
    </li>
  )
}

function QuickReplyEditor({ items, onChange }: { items: string[]; onChange: (items: string[]) => void }) {
  return (
    <div className="space-y-1.5">
      {items.map((item, index) => (
        <div key={index} className="flex items-center gap-1.5">
          <Input
            value={item}
            maxLength={80}
            placeholder="例如：怎么申请退货？"
            className="h-9 flex-1 text-[12.5px]"
            onChange={(event) => {
              const next = [...items]
              next[index] = event.target.value
              onChange(next)
            }}
          />
          <button
            type="button"
            aria-label="移除"
            onClick={() => onChange(items.filter((_, position) => position !== index))}
            className="focus-ring rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="size-3.5">
              <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      ))}

      {items.length < MAX_REPLIES ? (
        <Button
          size="sm"
          variant="subtle"
          className="w-full"
          onClick={() => onChange([...items, ''])}
          icon={<span className="text-[14px] leading-none">+</span>}
        >
          添加快捷问题
        </Button>
      ) : null}
    </div>
  )
}
