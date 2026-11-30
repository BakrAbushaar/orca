import { useEffect, useSyncExternalStore } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import type { LocalTeamUsageSummary } from '../../../../../shared/local-team-usage/local-team-usage-types'

const SLOW_MS = 60_000
// While a chat waits on a bot, its run should show up and clear within a few seconds.
const FAST_MS = 5_000

// Why a module store: the Agents and Usage sections share one read of the Hermes stores.
let summary: LocalTeamUsageSummary | null = null
const listeners = new Set<() => void>()
let fastRequests = 0
let stopPolling: (() => void) | null = null

function read(): void {
  // The web client's api has no local team bridge.
  const api: typeof window.api.localTeamUsage | undefined = window.api.localTeamUsage
  if (!api) {
    return
  }
  void api
    .get()
    .then((result) => {
      if (result.status !== 'ok') {
        return
      }
      summary = result.summary
      for (const listener of listeners) {
        listener()
      }
    })
    .catch(() => undefined)
}

function restartPolling(): void {
  stopPolling?.()
  stopPolling = null
  if (listeners.size === 0) {
    return
  }
  // Paused while the window is hidden and slowed while unfocused; catches up when shown.
  stopPolling = installWindowVisibilityInterval({
    run: read,
    intervalMs: fastRequests > 0 ? FAST_MS : SLOW_MS,
    slowWhileUnfocused: true
  })
}

function subscribe(listener: () => void): () => void {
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

const getSnapshot = (): LocalTeamUsageSummary | null => summary

/** The Hermes bots' sessions on this computer; `fast` re-reads every few seconds while true. */
export function useLocalTeamSummary(fast = false): LocalTeamUsageSummary | null {
  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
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
  return value
}
