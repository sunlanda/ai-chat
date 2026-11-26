import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { assetUrl } from '../../lib/api'
import { useChatConfig } from '../../lib/chatContext'
import { cn } from '../../lib/cn'
import { downloadImage } from '../../lib/download'
import { useI18n } from '../../lib/i18n'
import type { ImagePart } from '../../types/chat'
import { CloseIcon, DownloadIcon, ZoomInIcon, ZoomOutIcon } from '../ui/Icons'

interface ImageLightboxProps {
  image: ImagePart | null
  onClose: () => void
}

type SaveState = 'idle' | 'saving' | 'error'

export function ImageLightbox({ image, onClose }: ImageLightboxProps) {
  const { t } = useI18n()
  const config = useChatConfig()
  const [zoomed, setZoomed] = useState(false)
  const [saveState, setSaveState] = useState<SaveState>('idle')

  useEffect(() => {
    setZoomed(false)
    setSaveState('idle')
  }, [image?.url])

  useEffect(() => {
    if (!image) return
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [image, onClose])

  if (!image) return null

  const handleDownload = async (): Promise<void> => {
    setSaveState('saving')
    try {
      await downloadImage(image.url)
      setSaveState('idle')
    } catch {
      setSaveState('error')
    }
  }

  const toolbarButton =
    'grid h-9 w-9 place-items-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70'

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('lightbox.title')}
      className="fixed inset-0 z-[70] flex animate-fade-in flex-col bg-slate-950/85 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="flex items-center justify-between gap-3 px-4 py-3 text-white"
        onClick={(event) => event.stopPropagation()}
      >
        <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-white/90">
          {image.alt || t('lightbox.title')}
        </p>

        <div className="flex items-center gap-1">
          <button
            type="button"
            className={toolbarButton}
            onClick={() => setZoomed((value) => !value)}
            aria-label={zoomed ? t('lightbox.zoomOut') : t('lightbox.zoomIn')}
            title={zoomed ? t('lightbox.zoomOut') : t('lightbox.zoomIn')}
          >
            {zoomed ? <ZoomOutIcon className="h-4 w-4" /> : <ZoomInIcon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={saveState === 'saving'}
            aria-label={t('lightbox.download')}
            className="flex h-9 items-center gap-1.5 rounded-full px-2.5 text-white/80 transition hover:bg-white/15 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-60 sm:px-3"
          >
            {saveState === 'saving' ? (
              <span className="h-4 w-4 animate-spin rounded-full border-[1.5px] border-white/40 border-t-white" />
            ) : (
              <DownloadIcon className="h-4 w-4" />
            )}
            <span className="hidden text-[12px] font-medium sm:inline">
              {saveState === 'saving' ? t('lightbox.downloading') : t('lightbox.download')}
            </span>
          </button>

          <button
            type="button"
            className={toolbarButton}
            onClick={onClose}
            aria-label={t('lightbox.close')}
            title={t('lightbox.close')}
          >
            <CloseIcon className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>

      <div
        className="flex flex-1 items-center justify-center overflow-auto p-4 sm:p-8"
        onClick={(event) => event.stopPropagation()}
      >
        <img
          src={assetUrl(image.url)}
          alt={image.alt ?? ''}
          onClick={() => setZoomed((value) => !value)}
          className={cn(
            'max-h-[76vh] max-w-full rounded-xl object-contain shadow-[0_24px_80px_-24px_rgba(0,0,0,0.8)] transition-transform duration-300',
            zoomed ? 'scale-150 cursor-zoom-out' : 'cursor-zoom-in',
          )}
        />
      </div>

      <p
        className="px-4 pb-5 text-center text-[11px] text-white/55"
        onClick={(event) => event.stopPropagation()}
      >
        {saveState === 'error' ? <span className="text-rose-300">{t('lightbox.error')}</span> : t('lightbox.hint')}
      </p>
    </div>,
    // Inside the embeddable widget this is the ShadowRoot, otherwise <body>.
    config.portalRoot ?? document.body,
  )
}
