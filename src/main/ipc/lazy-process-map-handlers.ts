import { registerLazyIpcHandleGroup } from './lazy-ipc-handle-group'

const PROCESS_MAP_IPC_CHANNELS = ['processMap:get'] as const

export function registerLazyProcessMapHandlers(): void {
  registerLazyIpcHandleGroup(PROCESS_MAP_IPC_CHANNELS, async (ipc) => {
    const { registerProcessMapHandlers } = await import('./process-map')
    registerProcessMapHandlers(ipc)
  })
}
