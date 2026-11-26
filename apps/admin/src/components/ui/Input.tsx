import { cn } from '@ai-chat/chat-ui'
import { Children, cloneElement, isValidElement, useId } from 'react'
import type { InputHTMLAttributes, ReactElement, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'

const fieldBase =
  'rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 ' +
  'transition-colors focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 ' +
  'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400'

/**
 * `w-full` is the sensible default, but callers must be able to shrink a field
 * (e.g. a 148px status filter next to a flexible search box). Without
 * tailwind-merge both classes would survive and CSS order — not intent — would
 * decide, so we drop the default as soon as a width utility is supplied.
 */
const withWidth = (className?: string): string =>
  className && /(^|\s)(w-|min-w-|max-w-|flex-1|grow)/.test(className) ? className : cn('w-full', className)

/** Standalone label, for groups that are not a single form control. */
export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <span className="text-[12.5px] font-medium text-slate-700">{children}</span>
      {hint ? <span className="text-[11.5px] text-slate-400">{hint}</span> : null}
    </div>
  )
}

const isFormControl = (node: ReactNode): node is ReactElement<{ id?: string }> => {
  if (!isValidElement(node)) return false
  if (node.type === Input || node.type === Select || node.type === Textarea) return true
  return typeof node.type === 'string' && ['input', 'select', 'textarea'].includes(node.type)
}

/**
 * Label + control pair. The generated id is cloned onto the child so clicking
 * the label focuses the field and screen readers announce it correctly.
 */
export function Field({
  label,
  hint,
  description,
  children,
  className,
}: {
  label: ReactNode
  hint?: ReactNode
  description?: ReactNode
  children: ReactNode
  className?: string
}) {
  const id = useId()
  const items = Children.toArray(children)
  const [first, ...rest] = items
  const labelled = isFormControl(first)
  const control = labelled ? cloneElement(first, { id }) : first

  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        {labelled ? (
          <label htmlFor={id} className="text-[12.5px] font-medium text-slate-700">
            {label}
          </label>
        ) : (
          <span className="text-[12.5px] font-medium text-slate-700">{label}</span>
        )}
        {hint ? <span className="text-[11.5px] text-slate-400">{hint}</span> : null}
      </div>
      {labelled ? (
        <>
          {control}
          {rest}
        </>
      ) : (
        children
      )}
      {description ? <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-400">{description}</p> : null}
    </div>
  )
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(fieldBase, 'h-10', withWidth(className))} {...rest} />
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(fieldBase, 'resize-y py-2 leading-relaxed', withWidth(className))} {...rest} />
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(fieldBase, 'h-10 cursor-pointer pr-8', withWidth(className))} {...rest}>
      {children}
    </select>
  )
}
