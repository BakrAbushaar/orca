import { useEffect, useSyncExternalStore } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'

/** One shared poll per value, running only while a reader is mounted; `fast` readers speed it up. */
export function createPolledSessionStore<T>(options: {
  read: () => Promise<T | null>
  slowMs: number
  fastMs: number
}): (fast?: boolean) => T | null {
  let value: T | null = null
  const listeners = new Set<() => void>()
  let fastRequests = 0
  let stopPolling: (() => void) | null = null
  // A read can outlast the fast interval (machine checks wait up to 10 s on SSH); never stack them,
  // or a slow older answer could land after a newer one.
  let reading = false

  const read = (): void => {
    if (reading) {
      return
    }
    reading = true
    void options
      .read()
      .finally(() => {
        reading = false
      })
      .then((next) => {
        if (next === null) {
          return
        }
        value = next
        for (const listener of listeners) {
          listener()
        }
      })
      .catch(() => undefined)
  }

  const restartPolling = (): void => {
    stopPolling?.()
    stopPolling = null
    if (listeners.size === 0) {
      return
    }
    // Paused while the window is hidden and slowed while unfocused; catches up when shown.
    stopPolling = installWindowVisibilityInterval({
      run: read,
      intervalMs: fastRequests > 0 ? options.fastMs : options.slowMs,
      slowWhileUnfocused: true
    })
  }

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener)
    if (listeners.size === 1) {
      read()
      restartPolling()
    }
    return () => {
      listeners.delete(listener)
      if (listeners.size === 0) {
        restartPolling()
      }
    }
  }

  const getSnapshot = (): T | null => value

  return function usePolledSessionValue(fast = false): T | null {
    const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
    useEffect(() => {
      if (!fast) {
        return
      }
      fastRequests += 1
      if (fastRequests === 1) {
        read()
        restartPolling()
      }
      return () => {
        fastRequests -= 1
        if (fastRequests === 0) {
          restartPolling()
        }
      }
    }, [fast])
    return current
  }
}
