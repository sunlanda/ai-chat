import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { api, authToken, onUnauthorized } from '../api/client'
import type { AdminUser, MeResponse, TenantSettings, TenantStats, TenantSummary } from '../api/types'

type AuthStatus = 'loading' | 'anonymous' | 'authenticated'

interface AuthContextValue {
  status: AuthStatus
  user: AdminUser | null
  tenant: TenantSummary | null
  settings: TenantSettings | null
  stats: TenantStats | null
  error: string | null
  login(email: string, password: string): Promise<void>
  logout(): void
  /** Re-read `/api/auth/me` (used after settings changes and by polling). */
  refresh(options?: { silent?: boolean }): Promise<void>
  setSettings(settings: TenantSettings): void
  setStats(stats: TenantStats): void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(() => (authToken.get() ? 'loading' : 'anonymous'))
  const [profile, setProfile] = useState<MeResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const applyProfile = useCallback((next: MeResponse | null) => {
    setProfile(next)
    setStatus(next ? 'authenticated' : 'anonymous')
  }, [])

  const refresh = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (!authToken.get()) {
        applyProfile(null)
        return
      }
      try {
        const next = await api.me()
        if (!mounted.current) return
        applyProfile(next)
        setError(null)
      } catch (cause) {
        if (!mounted.current) return
        if (!options.silent) {
          applyProfile(null)
          setError(cause instanceof Error ? cause.message : '无法连接到服务端')
        }
      }
    },
    [applyProfile],
  )

  // Bootstrap: if a token is present, validate it before rendering the console.
  useEffect(() => {
    if (status === 'loading') void refresh()
  }, [status, refresh])

  // A 401 from any request immediately drops the session.
  useEffect(() => {
    onUnauthorized(() => {
      authToken.clear()
      applyProfile(null)
    })
    return () => onUnauthorized(null)
  }, [applyProfile])

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await api.login(email, password)
      authToken.set(result.token)
      const next = await api.me()
      applyProfile(next)
      setError(null)
    },
    [applyProfile],
  )

  const logout = useCallback(() => {
    authToken.clear()
    applyProfile(null)
  }, [applyProfile])

  const setSettings = useCallback((settings: TenantSettings) => {
    setProfile((current) => (current ? { ...current, settings } : current))
  }, [])

  const setStats = useCallback((stats: TenantStats) => {
    setProfile((current) => (current ? { ...current, stats } : current))
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user: profile?.user ?? null,
      tenant: profile?.tenant ?? null,
      settings: profile?.settings ?? null,
      stats: profile?.stats ?? null,
      error,
      login,
      logout,
      refresh,
      setSettings,
      setStats,
    }),
    [status, profile, error, login, logout, refresh, setSettings, setStats],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>')
  return context
}
