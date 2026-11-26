import { useSyncExternalStore } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChatWidget, type ChatPosition, type Locale } from '@ai-chat/chat-ui'
import styles from './widget.css?inline'

export interface WidgetOptions {
  /** Tenant public key (`pk_live_...`). Required. */
  tenant: string
  /** API origin. Defaults to the origin the script was served from. */
  api?: string
  locale?: Locale
  position?: ChatPosition
  /** Open the panel immediately (useful for demos and deep links). */
  open?: boolean
  botName?: string
}

export interface WidgetController {
  open: () => void
  close: () => void
  toggle: () => void
  isOpen: () => boolean
  destroy: () => void
}

const HOST_ID = 'ai-chat-widget-host'
const Z_INDEX = '2147483000'

/* ---------------------------------------------------------------- open state */

let openState = false
const listeners = new Set<() => void>()

const setOpenState = (next: boolean): void => {
  if (openState === next) return
  openState = next
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/* -------------------------------------------------------------- react bridge */

interface HostProps extends WidgetOptions {
  portalRoot: ShadowRoot
}

function WidgetHost({ open, portalRoot, ...options }: HostProps) {
  const isOpen = useSyncExternalStore(subscribe, () => openState, () => false)

  return (
    <ChatWidget
      tenantKey={options.tenant}
      apiBase={options.api}
      locale={options.locale}
      position={options.position}
      botName={options.botName}
      open={isOpen}
      onOpenChange={setOpenState}
      portalRoot={portalRoot}
    />
  )
}

/* ------------------------------------------------------------------- mounting */

const readScriptOptions = (): WidgetOptions | null => {
  const script = document.currentScript as HTMLScriptElement | null
  if (!script) return null
  const dataset = script.dataset
  const tenant = dataset.tenant?.trim()
  if (!tenant) return null

  const origin = (() => {
    try {
      return new URL(script.src).origin
    } catch {
      return ''
    }
  })()

  const locale = dataset.locale === 'en-US' || dataset.locale === 'zh-CN' ? dataset.locale : undefined
  const position =
    dataset.position === 'bottom-left' || dataset.position === 'bottom-right' ? dataset.position : undefined

  return {
    tenant,
    api: dataset.api?.trim() || origin,
    locale,
    position,
    open: dataset.open === 'true',
    botName: dataset.botName?.trim() || undefined,
  }
}

const instances = new Map<string, { root: Root; host: HTMLElement; controller: WidgetController }>()

export function initWidget(options: WidgetOptions): WidgetController | null {
  if (!options.tenant || typeof document === 'undefined') return null

  const existing = instances.get(options.tenant)
  if (existing) return existing.controller

  const host = document.createElement('div')
  host.id = `${HOST_ID}-${options.tenant}`
  // The host is a zero-size anchor; the widget itself is `position: fixed`.
  host.setAttribute('data-ai-chat', options.tenant)
  host.style.cssText = `all: initial; position: fixed; bottom: 0; ${options.position === 'bottom-left' ? 'left' : 'right'}: 0; width: 0; height: 0; z-index: ${Z_INDEX};`
  document.body.appendChild(host)

  const shadow = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = styles
  shadow.appendChild(style)

  const mountPoint = document.createElement('div')
  shadow.appendChild(mountPoint)

  const root = createRoot(mountPoint)
  root.render(<WidgetHost {...options} portalRoot={shadow} />)

  if (options.open) setOpenState(true)
  else openState = false

  const controller: WidgetController = {
    open: () => setOpenState(true),
    close: () => setOpenState(false),
    toggle: () => setOpenState(!openState),
    isOpen: () => openState,
    destroy: () => {
      root.unmount()
      host.remove()
      instances.delete(options.tenant)
      listeners.clear()
    },
  }

  instances.set(options.tenant, { root, host, controller })
  return controller
}

/* ------------------------------------------------------------------ bootstrap */

const autoMount = (): void => {
  const options = readScriptOptions()
  if (!options) {
    if (typeof console !== 'undefined') {
      console.warn('[ai-chat] Missing data-tenant on the widget script tag — nothing was mounted.')
    }
    return
  }
  initWidget(options)
}

declare global {
  interface Window {
    AIChat?: {
      init: (options: WidgetOptions) => WidgetController | null
      open: () => void
      close: () => void
      toggle: () => void
      version: string
    }
  }
}

window.AIChat = {
  init: initWidget,
  open: () => setOpenState(true),
  close: () => setOpenState(false),
  toggle: () => setOpenState(!openState),
  version: '2.0.0',
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', autoMount, { once: true })
} else {
  autoMount()
}
