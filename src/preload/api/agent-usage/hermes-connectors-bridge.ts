import { ipcRenderer } from 'electron'
import type { HermesConnectorsResult } from '../../../shared/hermes/hermes-connectors-types'
import type { PreloadApi } from '../../api-types'

export const hermesConnectorsApi = {
  get: (): Promise<HermesConnectorsResult> => ipcRenderer.invoke('hermesConnectors:get')
} satisfies PreloadApi['hermesConnectors']
