import type { Locale } from '../types/chat'
import { configureChat } from './api'

export type ChatPosition = 'bottom-right' | 'bottom-left'

export interface ChatConfig {
  /** API origin. Empty string means same origin. */
  apiBase?: string
  /** Tenant public key from the console (`pk_live_...`). Required for hosted mode. */
  tenantKey?: string
  locale?: Locale
  botName?: string
  subtitle?: string
  greeting?: Partial<Record<Locale, string>>
  themeColor?: string
  quickReplies?: Partial<Record<Locale, string[]>>
  position?: ChatPosition
  openByDefault?: boolean
  /** Stable visitor session id; defaults to a random id kept in sessionStorage. */
  sessionId?: string
  /** Mount target for overlays (lightbox). The widget passes its ShadowRoot. */
  portalRoot?: HTMLElement | ShadowRoot | null
}

export interface ResolvedChatConfig {
  apiBase: string
  tenantKey: string
  locale?: Locale
  botName: string
  subtitle: string
  greeting: Partial<Record<Locale, string>>
  quickReplies: Partial<Record<Locale, string[]>>
  themeColor: string
  position: ChatPosition
  openByDefault: boolean
  sessionId: string
  portalRoot: HTMLElement | ShadowRoot | null
}

export const DEFAULT_THEME_COLOR = '#4f46e5'

const SESSION_STORAGE_KEY = 'ai-chat.session'

const createSessionId = (): string => {
  const random = (): string => Math.random().toString(36).slice(2, 10)
  return `s_${Date.now().toString(36)}_${random()}${random()}`
}

const readSessionId = (): string => {
  try {
    const stored = window.sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (stored) return stored
    const created = createSessionId()
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, created)
    return created
  } catch {
    return createSessionId()
  }
}

/** `#rrggbb` → [r, g, b]; falls back to the default indigo on invalid input. */
const parseHex = (color: string): [number, number, number] => {
  const match = /^#?([0-9a-f]{6})$/i.exec(color.trim())
  if (!match?.[1]) return [79, 70, 229]
  const value = Number.parseInt(match[1], 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

const mix = (rgb: [number, number, number], target: number, weight: number): string => {
  const channels = rgb.map((channel) => Math.round(channel + (target - channel) * weight))
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

/**
 * Brand colour → the `--color-brand-*` ramp used by every component. Applied on
 * the host element so it also cascades into a ShadowRoot.
 */
export function themeVariables(color: string): Record<string, string> {
  const rgb = parseHex(color)
  return {
    '--color-brand-50': mix(rgb, 255, 0.94),
    '--color-brand-100': mix(rgb, 255, 0.88),
    '--color-brand-200': mix(rgb, 255, 0.76),
    '--color-brand-300': mix(rgb, 255, 0.55),
    '--color-brand-400': mix(rgb, 255, 0.28),
    '--color-brand-500': `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`,
    '--color-brand-600': mix(rgb, 0, 0.16),
    '--color-brand-700': mix(rgb, 0, 0.3),
    '--color-brand-800': mix(rgb, 0, 0.42),
  }
}

interface PublicConfigResponse {
  settings?: {
    botName?: string
    subtitle?: string
    greeting?: Partial<Record<Locale, string>>
    themeColor?: string
    quickReplies?: Partial<Record<Locale, string[]>>
    defaultLocale?: Locale
  }
}

const timeoutSignal = (ms: number): AbortSignal | undefined => {
  try {
    return AbortSignal.timeout(ms)
  } catch {
    return undefined
  }
}

/** Propagates props (and defaults) without any network call. */
export function buildLocalConfig(input: ChatConfig = {}): ResolvedChatConfig {
  return {
    apiBase: (input.apiBase ?? '').replace(/\/+$/, ''),
    tenantKey: input.tenantKey ?? '',
    locale: input.locale,
    botName: input.botName ?? '',
    subtitle: input.subtitle ?? '',
    greeting: input.greeting ?? {},
    quickReplies: input.quickReplies ?? {},
    themeColor: input.themeColor ?? DEFAULT_THEME_COLOR,
    position: input.position ?? 'bottom-right',
    openByDefault: input.openByDefault ?? false,
    sessionId: input.sessionId ?? readSessionId(),
    portalRoot: input.portalRoot ?? null,
  }
}

/**
 * Merge props with the tenant's console settings.
 *
 * Server-side branding wins over the defaults but never over an explicit prop,
 * so an integrator can always override a single field on the page.
 */
export async function resolveChatConfig(input: ChatConfig = {}): Promise<ResolvedChatConfig> {
  const resolved = buildLocalConfig(input)

  configureChat({ apiBase: resolved.apiBase, tenantKey: resolved.tenantKey })
  if (!resolved.tenantKey) return resolved

  try {
    const response = await fetch(
      `${resolved.apiBase}/api/public/config?key=${encodeURIComponent(resolved.tenantKey)}`,
      { signal: timeoutSignal(2_500) },
    )
    if (!response.ok) return resolved

    const body = (await response.json()) as PublicConfigResponse
    const settings = body.settings
    if (!settings) return resolved

    return {
      ...resolved,
      botName: input.botName ?? settings.botName ?? '',
      subtitle: input.subtitle ?? settings.subtitle ?? '',
      greeting: { ...(settings.greeting ?? {}), ...(input.greeting ?? {}) },
      quickReplies: { ...(settings.quickReplies ?? {}), ...(input.quickReplies ?? {}) },
      themeColor: input.themeColor ?? settings.themeColor ?? DEFAULT_THEME_COLOR,
      locale: input.locale ?? settings.defaultLocale,
    }
  } catch {
    // Offline or CORS blocked: the widget still works with local defaults.
    return resolved
  }
}
