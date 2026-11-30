import { runProcess } from '@orca/process-host'
import {
  parseLaunchctlList,
  parseProxmoxLists,
  parseSystemctlIsActive
} from '../../shared/process-map/process-map-parsers'
import type { ProcessMapItem, ProcessMapMachine } from '../../shared/process-map/process-map-types'
import type { ProcessMapMachineConfig } from './process-map-config'

const SSH_TIMEOUT_MS = 10_000
const HTTP_TIMEOUT_MS = 4_000
const SPLIT = '__ORCA_PROCESS_MAP_SPLIT__'

type SshSection = 'qm' | 'pct' | 'launchctl' | 'systemctl'

/** Read-only commands only; names were validated by the config schema before reaching here. */
function sshSections(machine: ProcessMapMachineConfig): { section: SshSection; command: string }[] {
  const sections: { section: SshSection; command: string }[] = []
  if (machine.proxmox) {
    sections.push({ section: 'qm', command: 'qm list' }, { section: 'pct', command: 'pct list' })
  }
  if (machine.launchd.length > 0) {
    sections.push({ section: 'launchctl', command: 'launchctl list' })
  }
  if (machine.systemd.length > 0) {
    sections.push({
      section: 'systemctl',
      command: `systemctl is-active ${machine.systemd.map((entry) => entry.unit).join(' ')}`
    })
  }
  return sections
}

async function runSshSections(
  alias: string,
  sections: readonly { section: SshSection; command: string }[]
): Promise<Map<SshSection, string> | { error: string }> {
  const script = sections.map((entry) => entry.command).join(`; echo ${SPLIT}; `)
  try {
    const result = await runProcess({
      program: 'ssh',
      args: ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', '--', alias, script],
      timeoutMs: SSH_TIMEOUT_MS,
      maxOutputBytes: 512 * 1024
    })
    // A failing `systemctl is-active` exits non-zero but still prints; only no output means unreached.
    if (
      result.timedOut ||
      (result.code !== 0 && !result.stdout.includes(SPLIT) && !result.stdout.trim())
    ) {
      return {
        error: result.timedOut
          ? 'ssh timed out'
          : result.stderr.trim().split('\n')[0] || 'ssh failed'
      }
    }
    const parts = result.stdout.split(SPLIT)
    return new Map(sections.map((entry, index) => [entry.section, parts[index] ?? '']))
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * Every response body must be read or cancelled. An unread body leaves undici's parser paused,
 * and when the server then closes the socket, Node's bundled undici throws
 * `assert(!this.paused)` from a socket event: an uncaught exception that quits Orca.
 */
async function discardBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel()
  } catch {
    // Already closed or errored: nothing left to release.
  }
}

async function readLoadedModel(url: string): Promise<string | null | undefined> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) })
    if (!response.ok) {
      await discardBody(response)
      return null
    }
    const body: unknown = await response.json()
    if (body && typeof body === 'object') {
      const record = body as Record<string, unknown>
      const id = record.id ?? record.model ?? record.loaded
      return typeof id === 'string' && id ? id : null
    }
    return null
  } catch {
    // undefined: the server did not answer at all.
    return undefined
  }
}

async function checkEndpoint(label: string, url: string): Promise<ProcessMapItem> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) })
    // Only the status matters here; release the body so the socket closes cleanly.
    await discardBody(response)
    return {
      kind: 'endpoint',
      id: url,
      label,
      state: response.status < 500 ? 'up' : 'down',
      detail: `${response.status} · ${url}`
    }
  } catch {
    return { kind: 'endpoint', id: url, label, state: 'down', detail: url }
  }
}

function serviceItems(
  machine: ProcessMapMachineConfig,
  sections: Map<SshSection, string> | null
): ProcessMapItem[] {
  const items: ProcessMapItem[] = []
  const launchctl = sections?.has('launchctl')
    ? parseLaunchctlList(sections.get('launchctl')!)
    : null
  for (const entry of machine.launchd) {
    const row = launchctl?.get(entry.service)
    items.push({
      kind: 'service',
      id: entry.service,
      label: entry.label,
      state: !launchctl ? 'unknown' : row?.pid ? 'up' : 'down',
      detail: row?.pid ? `${entry.service} · pid ${row.pid}` : entry.service
    })
  }
  const systemctl = sections?.has('systemctl')
    ? parseSystemctlIsActive(
        sections.get('systemctl')!,
        machine.systemd.map((entry) => entry.unit)
      )
    : null
  for (const entry of machine.systemd) {
    const state = systemctl?.get(entry.unit)
    items.push({
      kind: 'service',
      id: entry.unit,
      label: entry.label,
      state: !systemctl ? 'unknown' : state === 'active' ? 'up' : 'down',
      detail: `${entry.unit} · ${state ?? 'unknown'}`
    })
  }
  return items
}

/** Checks one machine: its model server, its SSH-side lists and its endpoints, all read-only. */
export async function checkProcessMapMachine(
  machine: ProcessMapMachineConfig
): Promise<ProcessMapMachine> {
  const sections = sshSections(machine)
  const [ssh, loadedModel, endpoints] = await Promise.all([
    machine.ssh && sections.length > 0 ? runSshSections(machine.ssh, sections) : null,
    machine.modelServer ? readLoadedModel(machine.modelServer) : null,
    Promise.all(machine.http.map((entry) => checkEndpoint(entry.label, entry.url)))
  ])
  const sshOk = ssh instanceof Map ? ssh : null
  const items = [
    ...(sshOk?.has('qm') ? parseProxmoxLists(sshOk.get('qm')!, sshOk.get('pct') ?? '') : []),
    ...serviceItems(machine, sshOk),
    ...endpoints
  ]
  const answers = [
    ssh === null ? null : sshOk !== null,
    machine.modelServer ? loadedModel !== undefined : null,
    ...endpoints.map((item) => item.state === 'up')
  ].filter((answer): answer is boolean => answer !== null)
  return {
    id: machine.id,
    label: machine.label,
    sshNames: [...(machine.ssh ? [machine.ssh] : []), ...machine.aliases],
    reachable: answers.length === 0 ? null : answers.some(Boolean),
    modelServer: machine.modelServer ? { loadedModel: loadedModel ?? null } : null,
    items,
    ...(ssh && !(ssh instanceof Map) ? { error: ssh.error } : {})
  }
}
