import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { cn } from '../../lib/cn'
import { useI18n } from '../../lib/i18n'
import { uploadImage, validateImageFile } from '../../lib/uploadImage'
import type { Attachment, ImagePart } from '../../types/chat'
import { AlertIcon, ArrowUpIcon, CloseIcon, ImageIcon, StopIcon } from '../ui/Icons'

const MAX_ATTACHMENTS = 3
const createId = (): string => `a_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`

interface ComposerProps {
  streaming: boolean
  onSend: (text: string, images: ImagePart[]) => void
  onStop: () => void
}

export function Composer({ streaming, onSend, onStop }: ComposerProps) {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [error, setError] = useState<string | null>(null)

  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const attachmentsRef = useRef(attachments)

  useEffect(() => {
    attachmentsRef.current = attachments
  }, [attachments])

  useEffect(() => {
    const element = textareaRef.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 120)}px`
  }, [text])

  useEffect(
    () => () => {
      attachmentsRef.current.forEach((attachment) => URL.revokeObjectURL(attachment.preview))
    },
    [],
  )

  const readyImages = attachments.filter((attachment) => attachment.status === 'ready' && attachment.url)
  const uploading = attachments.some((attachment) => attachment.status === 'uploading')
  const canSend = !streaming && !uploading && (text.trim().length > 0 || readyImages.length > 0)

  const addFiles = (files: FileList | null): void => {
    if (!files || files.length === 0) return
    const remaining = MAX_ATTACHMENTS - attachments.length
    if (remaining <= 0) {
      setError(t('composer.errorMax'))
      return
    }

    Array.from(files)
      .slice(0, remaining)
      .forEach((file) => {
        const validation = validateImageFile(file)
        if (validation !== 'ok') {
          setError(t(validation === 'type' ? 'composer.errorType' : 'composer.errorSize'))
          return
        }

        setError(null)
        const id = createId()
        const preview = URL.createObjectURL(file)
        setAttachments((previous) => [...previous, { id, preview, status: 'uploading' }])

        void uploadImage(file)
          .then((uploaded) => {
            setAttachments((previous) =>
              previous.map((attachment) =>
                attachment.id === id ? { ...attachment, status: 'ready', url: uploaded.url } : attachment,
              ),
            )
          })
          .catch(() => {
            setAttachments((previous) =>
              previous.map((attachment) =>
                attachment.id === id
                  ? { ...attachment, status: 'error', error: t('composer.errorUpload') }
                  : attachment,
              ),
            )
            setError(t('composer.errorUpload'))
          })
      })
  }

  const removeAttachment = (id: string): void => {
    setAttachments((previous) => {
      const target = previous.find((attachment) => attachment.id === id)
      if (target) URL.revokeObjectURL(target.preview)
      return previous.filter((attachment) => attachment.id !== id)
    })
  }

  const handleSend = (): void => {
    if (!canSend) return
    onSend(text, readyImages.map((attachment) => ({ type: 'image', url: attachment.url as string })))
    setText('')
    setAttachments((previous) => {
      previous.forEach((attachment) => URL.revokeObjectURL(attachment.preview))
      return []
    })
    setError(null)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      handleSend()
    }
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    addFiles(event.target.files)
    event.target.value = ''
  }

  return (
    <div className="border-t border-slate-200/70 bg-white px-3 pb-3 pt-2.5">
      {attachments.length > 0 ? (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {attachments.map((attachment) => (
            <div
              key={attachment.id}
              className="group relative h-14 w-14 overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
            >
              <img src={attachment.preview} alt="" className="h-full w-full object-cover" />
              {attachment.status === 'uploading' ? (
                <div className="absolute inset-0 grid place-items-center bg-slate-900/45 text-[9px] font-medium text-white">
                  <span className="h-4 w-4 animate-spin rounded-full border-[1.5px] border-white/40 border-t-white" />
                </div>
              ) : null}
              {attachment.status === 'error' ? (
                <div className="absolute inset-0 grid place-items-center bg-rose-500/70 text-white">
                  <AlertIcon className="h-4 w-4" />
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => removeAttachment(attachment.id)}
                aria-label={t('composer.removeImage')}
                className="absolute right-0.5 top-0.5 grid h-4.5 w-4.5 place-items-center rounded-full bg-slate-900/70 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
              >
                <CloseIcon className="h-3 w-3" />
              </button>
            </div>
          ))}
          <span className="self-end pb-0.5 text-[10px] text-slate-400">
            {t('composer.counter', { count: attachments.length })}
          </span>
        </div>
      ) : null}

      {error ? (
        <p className="mb-1.5 flex items-center gap-1 text-[11px] text-rose-500">
          <AlertIcon className="h-3.5 w-3.5" />
          {error}
        </p>
      ) : null}

      <div className="flex items-end gap-1.5 rounded-[18px] border border-slate-200 bg-slate-50/80 p-1.5 transition focus-within:border-brand-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-500/10">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          multiple
          className="hidden"
          onChange={handleFileChange}
          data-testid="image-input"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label={t('composer.attach')}
          title={t('composer.attach')}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-white hover:text-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        >
          <ImageIcon className="h-[18px] w-[18px]" />
        </button>

        <textarea
          ref={textareaRef}
          value={text}
          rows={1}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('composer.placeholder')}
          aria-label={t('composer.placeholder')}
          maxLength={4000}
          className="max-h-[120px] min-h-8 flex-1 resize-none bg-transparent py-1.5 text-[13.5px] leading-5 text-slate-800 outline-none placeholder:text-slate-400"
        />

        {streaming ? (
          <button
            type="button"
            onClick={onStop}
            aria-label={t('composer.stop')}
            title={t('composer.stop')}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-900 text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
          >
            <StopIcon className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend}
            aria-label={t('composer.send')}
            title={t('composer.send')}
            className={cn(
              'grid h-8 w-8 shrink-0 place-items-center rounded-full text-white transition',
              canSend
                ? 'bg-gradient-to-br from-brand-500 to-violet-500 shadow-[0_6px_16px_-6px_rgba(79,70,229,0.9)] hover:brightness-105 active:scale-95'
                : 'cursor-not-allowed bg-slate-300',
            )}
          >
            <ArrowUpIcon className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2 px-1 text-[10px] text-slate-400">
        <span className="hidden shrink-0 whitespace-nowrap sm:inline">{t('composer.hint')}</span>
        <span className="mx-auto truncate whitespace-nowrap sm:mx-0">{t('composer.disclaimer')}</span>
      </div>
    </div>
  )
}
