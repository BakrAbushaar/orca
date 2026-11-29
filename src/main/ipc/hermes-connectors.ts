import { ipcMain } from 'electron'
import { readHermesConnectors } from '../hermes/hermes-connectors'
import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'

export function registerHermesConnectorsHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle('hermesConnectors:get', () => readHermesConnectors())
}
