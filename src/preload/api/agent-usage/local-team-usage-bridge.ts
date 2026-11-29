import { ipcRenderer } from 'electron'
import type { LocalTeamUsageResult } from '../../../shared/local-team-usage/local-team-usage-types'
import type { PreloadApi } from '../../api-types'

export const localTeamUsageApi = {
  get: (): Promise<LocalTeamUsageResult> => ipcRenderer.invoke('localTeamUsage:get')
} satisfies PreloadApi['localTeamUsage']
