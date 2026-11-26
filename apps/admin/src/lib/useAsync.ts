import { useCallback, useEffect, useRef, useState } from 'react'

export interface AsyncResult<T> {
  data: T | null
  error: string | null
  loading: boolean
  reload: () => void
  setData: (next: T | ((current: T | null) => T | null)) => void
}

/**
 * Small request hook: aborts in-flight work on unmount/dep change, keeps the
 * previous payload visible while refetching (no layout flicker) and exposes a
 * manual `reload` for "重试" buttons and polling.
 */
export function useAsync<T>(loader: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[] = []): AsyncResult<T> {
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  const [tick, setTick] = useState(0)
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    setLoading(true)
    setError(null)

    loaderRef
      .current(controller.signal)
      .then((value) => {
        if (!active) return
        setData(value)
        setLoading(false)
      })
      .catch((cause: unknown) => {
        if (!active) return
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        if (cause instanceof Error && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : '请求失败')
        setLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps])

  const reload = useCallback(() => setTick((value) => value + 1), [])

  return { data, error, loading, reload, setData }
}

/** Runs `callback` on an interval; pauses while the tab is hidden. */
export function usePolling(callback: () => void, intervalMs: number, enabled = true): void {
  const callbackRef = useRef(callback)
  callbackRef.current = callback

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return
    const id = setInterval(() => {
      if (document.visibilityState === 'hidden') return
      callbackRef.current()
    }, intervalMs)
    return () => clearInterval(id)
  }, [intervalMs, enabled])
}
