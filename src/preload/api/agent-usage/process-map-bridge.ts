import { ipcRenderer } from 'electron'
import type { ProcessMapResult } from '../../../shared/process-map/process-map-types'
import type { PreloadApi } from '../../api-types'

export const processMapApi = {
  get: (): Promise<ProcessMapResult> => ipcRenderer.invoke('processMap:get')
} satisfies PreloadApi['processMap']
