import type { LocalTeamUsageSummary } from '../../../../../shared/local-team-usage/local-team-usage-types'
import { createPolledSessionStore } from './polled-session-store'

/** The Hermes bots' sessions on this computer; `fast` re-reads every few seconds while a chat waits on one. */
export const useLocalTeamSummary = createPolledSessionStore<LocalTeamUsageSummary>({
  read: async () => {
    // The web client's api has no local team bridge.
    const api: typeof window.api.localTeamUsage | undefined = window.api.localTeamUsage
    if (!api) {
      return null
    }
    const result = await api.get()
    return result.status === 'ok' ? result.summary : null
  },
  slowMs: 60_000,
  fastMs: 5_000
})
