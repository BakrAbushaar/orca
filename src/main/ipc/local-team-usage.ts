import { ipcMain } from 'electron'
import { readLocalTeamUsage } from '../local-team-usage/local-team-usage-service'
import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'

export function registerLocalTeamUsageHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle('localTeamUsage:get', () => readLocalTeamUsage())
}
