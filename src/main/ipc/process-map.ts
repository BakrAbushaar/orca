import { ipcMain } from 'electron'
import { readProcessMap } from '../process-map/process-map-service'
import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'

export function registerProcessMapHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle('processMap:get', () => readProcessMap())
}
