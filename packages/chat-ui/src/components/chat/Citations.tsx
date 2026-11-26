import { useState } from 'react'
import { cn } from '../../lib/cn'
import { useI18n } from '../../lib/i18n'
import type { ChatCitation } from '../../types/chat'
import { BookIcon, ChevronDownIcon } from '../ui/Icons'

interface CitationsProps {
  citations: ChatCitation[]
}

/**
 * Grounding sources under an answer. Collapsed by default so the bubble stays
 * compact, expandable to inspect the exact passages the model was given.
 */
export function Citations({ citations }: CitationsProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)

  if (citations.length === 0) return null

  return (
    <div className="mt-2 border-t border-slate-200/70 pt-1.5" data-testid="citations">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-1 rounded-md py-0.5 text-[10.5px] font-medium text-slate-400 transition hover:text-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      >
        <BookIcon className="h-3 w-3" />
        <span>
          {t('citations.label')} · {citations.length}
        </span>
        <ChevronDownIcon className={cn('h-3 w-3 transition-transform', open ? 'rotate-180' : '')} />
        <span className="sr-only">{open ? t('citations.collapse') : t('citations.expand')}</span>
      </button>

      {open ? (
        <ol className="mt-1 space-y-1">
          {citations.map((citation) => (
            <li
              key={`${citation.index}-${citation.documentId}`}
              className="rounded-lg bg-slate-50 px-2 py-1.5 text-[10.5px] leading-4"
            >
              <p className="font-medium text-slate-600">
                [{citation.index}] {citation.documentTitle}
                {citation.chapterTitle ? <span className="font-normal text-slate-400"> · {citation.chapterTitle}</span> : null}
              </p>
              <p className="mt-0.5 line-clamp-3 text-slate-400">{citation.snippet}</p>
              <p className="mt-0.5 text-[9.5px] text-slate-300">
                {t('citations.match', { score: citation.score.toFixed(2) })}
              </p>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  )
}
