import type {
  ProcessMapMachine,
  ProcessMapResult
} from '../../shared/process-map/process-map-types'
import { processMapConfigPath, readProcessMapConfig } from './process-map-config'
import { checkProcessMapMachine } from './process-map-machine-checks'
import { readProcessMapTerminals } from './process-map-terminals'

// Machine checks open SSH sessions; several Session tabs or quick re-reads share one round.
const MACHINE_CACHE_MS = 15_000

let machineCache: { at: number; key: string; machines: Promise<ProcessMapMachine[]> } | null = null

/** Every configured machine's state and this computer's terminals, for the Session tab's flows. */
export async function readProcessMap(): Promise<ProcessMapResult> {
  const config = await readProcessMapConfig()
  const machinesConfig = config.status === 'ok' ? config.machines : []
  const key = JSON.stringify(machinesConfig)
  const now = Date.now()
  if (!machineCache || machineCache.key !== key || now - machineCache.at > MACHINE_CACHE_MS) {
    machineCache = {
      at: now,
      key,
      machines: Promise.all(machinesConfig.map((machine) => checkProcessMapMachine(machine)))
    }
  }
  const [machines, terminals] = await Promise.all([
    machineCache.machines,
    readProcessMapTerminals().catch(() => [])
  ])
  return {
    configPath: processMapConfigPath(),
    configured: config.status === 'ok' && machinesConfig.length > 0,
    ...(config.status === 'invalid' ? { configError: config.error } : {}),
    machines,
    terminals,
    checkedAt: now
  }
}
