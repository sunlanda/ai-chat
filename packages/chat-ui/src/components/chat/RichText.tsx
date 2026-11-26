import { Fragment, useMemo } from 'react'
import { parseRichText } from '../../lib/format'

interface RichTextProps {
  text: string
  /** Renders a blinking caret at the very end (used while streaming). */
  showCaret?: boolean
}

export function RichText({ text, showCaret = false }: RichTextProps) {
  const blocks = useMemo(() => parseRichText(text), [text])

  return (
    <div className="space-y-1.5 text-[13.5px] leading-[1.65]">
      {blocks.map((block, blockIndex) => {
        const isLast = blockIndex === blocks.length - 1
        const caret = showCaret && isLast ? (
          <span
            aria-hidden
            className="ml-0.5 inline-block h-[14px] w-[2px] translate-y-[2px] animate-caret rounded-full bg-current"
          />
        ) : null

        const content = block.tokens.map((token, tokenIndex) => {
          if (token.type === 'strong') {
            return (
              <strong key={tokenIndex} className="font-semibold">
                {token.value}
              </strong>
            )
          }
          if (token.type === 'code') {
            return (
              <code
                key={tokenIndex}
                className="rounded-md bg-slate-900/[0.07] px-1 py-0.5 font-mono text-[12px] text-slate-800"
              >
                {token.value}
              </code>
            )
          }
          return <Fragment key={tokenIndex}>{token.value}</Fragment>
        })

        if (block.type === 'bullet') {
          return (
            <div key={blockIndex} className="flex gap-2">
              <span aria-hidden className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-current opacity-40" />
              <p className="whitespace-pre-line">
                {content}
                {caret}
              </p>
            </div>
          )
        }

        if (block.type === 'quote') {
          return (
            <blockquote
              key={blockIndex}
              className="whitespace-pre-line border-l-2 border-current/20 pl-2.5 text-[0.95em] opacity-80"
            >
              {content}
              {caret}
            </blockquote>
          )
        }

        return (
          <p key={blockIndex} className="whitespace-pre-line">
            {content}
            {caret}
          </p>
        )
      })}
    </div>
  )
}
