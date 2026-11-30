import type { ProcessMapResult } from '../../../../../shared/process-map/process-map-types'
import { createPolledSessionStore } from './polled-session-store'

/** Configured machines' checks and this computer's terminals, re-read while the Session tab is open. */
export const useProcessMap = createPolledSessionStore<ProcessMapResult>({
  read: async () => {
    // The web client's api has no process map bridge.
    const api: typeof window.api.processMap | undefined = window.api.processMap
    return api ? api.get() : null
  },
  slowMs: 20_000,
  fastMs: 5_000
})
