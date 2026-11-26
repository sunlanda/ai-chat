import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Locale } from '../../types/chat'
import { enUS } from './en-US'
import { zhCN, type Dictionary, type LocaleMessages, type MessageKey } from './zh-CN'

export type { MessageKey, LocaleMessages }
export const LOCALE_STORAGE_KEY = 'ai-chat.locale'
export const SUPPORTED_LOCALES: readonly Locale[] = ['zh-CN', 'en-US']

const DICTIONARIES: Record<Locale, Dictionary> = {
  'zh-CN': zhCN,
  'en-US': enUS,
}

export type TranslateParams = Record<string, string | number>
export type Translate = (key: MessageKey | string, params?: TranslateParams) => string

const interpolate = (template: string, params?: TranslateParams): string => {
  if (!params) return template
  return Object.entries(params).reduce(
    (output, [name, value]) => output.replaceAll(`{${name}}`, String(value)),
    template,
  )
}

/** Pure translate helper (also handy in unit tests). */
export function translate(
  locale: Locale,
  key: MessageKey | string,
  params?: TranslateParams,
  extra?: LocaleMessages,
): string {
  const fromExtra = extra?.[locale]?.[key]
  const template = fromExtra ?? (DICTIONARIES[locale] as Record<string, string>)[key] ?? key
  return interpolate(template, params)
}

export function detectLocale(): Locale {
  if (typeof navigator === 'undefined') return 'zh-CN'
  return navigator.language?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US'
}

export function readStoredLocale(): Locale | null {
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    return SUPPORTED_LOCALES.includes(stored as Locale) ? (stored as Locale) : null
  } catch {
    return null
  }
}

interface I18nContextValue {
  locale: Locale
  setLocale: (locale: Locale) => void
  toggleLocale: () => void
  t: Translate
}

const I18nContext = createContext<I18nContextValue | null>(null)

export interface I18nProviderProps {
  children: ReactNode
  initialLocale?: Locale
  /** App-specific copy (landing page, docs…) layered on top of the widget dictionary. */
  messages?: LocaleMessages
  /** Keep the choice in localStorage. Disable when embedding several widgets. */
  persist?: boolean
}

export function I18nProvider({ children, initialLocale, messages, persist = true }: I18nProviderProps) {
  const [locale, setLocale] = useState<Locale>(() => initialLocale ?? readStoredLocale() ?? detectLocale())

  useEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.lang = locale
    if (!persist) return
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
    } catch {
      // Storage can be unavailable (private mode); language still works in memory.
    }
  }, [locale, persist])

  const t = useCallback<Translate>(
    (key, params) => translate(locale, key, params, messages),
    [locale, messages],
  )
  const toggleLocale = useCallback(() => {
    setLocale((current) => (current === 'zh-CN' ? 'en-US' : 'zh-CN'))
  }, [])

  const value = useMemo<I18nContextValue>(
    () => ({ locale, setLocale, toggleLocale, t }),
    [locale, t, toggleLocale],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext)
  if (!context) throw new Error('useI18n must be used inside <I18nProvider>')
  return context
}

/**
 * Returns the ambient provider, or `null` when the widget is mounted on a page
 * that has no provider yet. Lets `<ChatWidget>` reuse the host page's language
 * state instead of nesting a second provider.
 */
export function useOptionalI18n(): I18nContextValue | null {
  return useContext(I18nContext)
}
