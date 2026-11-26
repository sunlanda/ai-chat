import { CheckIcon, CopyIcon } from '@ai-chat/chat-ui'
import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Copy-to-clipboard with a transient confirmation. `navigator.clipboard` needs a
 * secure context, so we fall back to a hidden textarea (plain-http intranet
 * deployments are a real scenario for self-hosted consoles).
 */
export function CopyButton({
  value,
  label = '复制',
  className,
  compact = false,
}: {
  value: string
  label?: string
  className?: string
  compact?: boolean
}) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  const copy = useCallback(async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value)
      } else {
        const textarea = document.createElement('textarea')
        textarea.value = value
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
      }
      setCopied(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }, [value])

  return (
    <button
      type="button"
      onClick={() => void copy()}
      className={
        className ??
        `focus-ring inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-medium transition-colors ${
          copied ? 'text-emerald-600' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
        }`
      }
      aria-label={copied ? '已复制' : label}
    >
      {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
      {compact ? null : <span>{copied ? '已复制' : label}</span>}
    </button>
  )
}
