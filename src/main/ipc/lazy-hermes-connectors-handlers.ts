import { registerLazyIpcHandleGroup } from './lazy-ipc-handle-group'

const HERMES_CONNECTORS_IPC_CHANNELS = ['hermesConnectors:get'] as const

export function registerLazyHermesConnectorsHandlers(): void {
  registerLazyIpcHandleGroup(HERMES_CONNECTORS_IPC_CHANNELS, async (ipc) => {
    const { registerHermesConnectorsHandlers } = await import('./hermes-connectors')
    registerHermesConnectorsHandlers(ipc)
  })
}
