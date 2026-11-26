import { useCallback, useEffect, useRef } from 'react'

/**
 * Keeps a scroll container pinned to the bottom while new tokens arrive,
 * but stops auto-scrolling as soon as the user scrolls up to read history.
 */
export function useAutoScroll<T extends HTMLElement>(dependency: unknown) {
  const ref = useRef<T | null>(null)
  const pinned = useRef(true)

  const onScroll = useCallback((): void => {
    const element = ref.current
    if (!element) return
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight
    pinned.current = distance < 96
  }, [])

  useEffect(() => {
    const element = ref.current
    if (!element || !pinned.current) return
    element.scrollTop = element.scrollHeight
  }, [dependency])

  return { ref, onScroll }
}
