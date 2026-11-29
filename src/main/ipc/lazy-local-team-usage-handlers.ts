import { registerLazyIpcHandleGroup } from './lazy-ipc-handle-group'

const LOCAL_TEAM_USAGE_IPC_CHANNELS = ['localTeamUsage:get'] as const

export function registerLazyLocalTeamUsageHandlers(): void {
  registerLazyIpcHandleGroup(LOCAL_TEAM_USAGE_IPC_CHANNELS, async (ipc) => {
    const { registerLocalTeamUsageHandlers } = await import('./local-team-usage')
    registerLocalTeamUsageHandlers(ipc)
  })
}
