import type { ProcessMapItem } from './process-map-types'

/** Splits a command line on whitespace, keeping double- or single-quoted runs whole. */
export function splitCommandLine(command: string): string[] {
  const tokens: string[] = []
  const pattern = /"([^"]*)"|'([^']*)'|(\S+)/g
  for (const match of command.matchAll(pattern)) {
    tokens.push(match[1] ?? match[2] ?? match[3] ?? '')
  }
  return tokens
}

/** The file name of a program path, without `.exe`, lowercased: `C:\…\ssh.exe` reads as `ssh`. */
export function programName(path: string): string {
  const base = path.split(/[\\/]/).pop() ?? path
  return base.replace(/\.exe$/i, '').toLowerCase()
}

// OpenSSH options that take a value as the next argument (`-p 22`, `-i key`, `-o Opt=x`).
const SSH_OPTIONS_WITH_VALUE = new Set('BbcDEeFIiJLlmOoPpQRSWw'.split(''))

export type SshDestination = { host: string; user: string | null; remoteCommand: string | null }

/** Where an `ssh` command line connects: its destination's host and user, and any remote command. */
export function parseSshCommandLine(command: string): SshDestination | null {
  const tokens = splitCommandLine(command)
  if (tokens.length === 0 || programName(tokens[0]!) !== 'ssh') {
    return null
  }
  let index = 1
  let user: string | null = null
  while (index < tokens.length) {
    const token = tokens[index]!
    if (token === '--') {
      index += 1
      break
    }
    if (!token.startsWith('-') || token === '-') {
      break
    }
    // getopt rules: in a cluster like `-tt`, `-vp 22` or `-p22`, the first letter that takes a
    // value ends the cluster; the rest of the token is that value, or else the next argument is.
    const letters = token.slice(1)
    const valueAt = [...letters].findIndex((letter) => SSH_OPTIONS_WITH_VALUE.has(letter))
    if (valueAt === -1) {
      index += 1
      continue
    }
    const inline = letters.slice(valueAt + 1)
    const value = inline || (tokens[index + 1] ?? null)
    if (letters[valueAt] === 'l') {
      user = value
    }
    index += inline ? 1 : 2
  }
  const destination = tokens[index]
  if (!destination) {
    return null
  }
  const parsed = /^(?:ssh:\/\/)?(?:([^@]+)@)?(\[[^\]]+\]|[^:/]+)/.exec(destination)
  if (!parsed) {
    return null
  }
  const remote = tokens.slice(index + 1).join(' ')
  return {
    host: parsed[2]!.replace(/^\[|\]$/g, ''),
    user: parsed[1] ?? user,
    remoteCommand: remote || null
  }
}

/** Proxmox `qm list` (VMs) and `pct list` (containers) as items; the name is each row's last column. */
export function parseProxmoxLists(qmOutput: string, pctOutput: string): ProcessMapItem[] {
  const items: ProcessMapItem[] = []
  for (const line of qmOutput.split(/\r?\n/)) {
    const match = /^\s*(\d+)\s+(\S+)\s+(\S+)/.exec(line)
    if (match) {
      items.push({
        kind: 'vm',
        id: match[1]!,
        label: match[2]!,
        state: proxmoxState(match[3]!),
        detail: `VM ${match[1]} · ${match[3]}`
      })
    }
  }
  for (const line of pctOutput.split(/\r?\n/)) {
    const columns = line.trim().split(/\s+/)
    if (columns.length >= 3 && /^\d+$/.test(columns[0]!)) {
      items.push({
        kind: 'container',
        id: columns[0]!,
        label: columns.at(-1)!,
        state: proxmoxState(columns[1]!),
        detail: `CT ${columns[0]} · ${columns[1]}`
      })
    }
  }
  return items
}

function proxmoxState(status: string): ProcessMapItem['state'] {
  return status === 'running' ? 'up' : status === 'stopped' ? 'down' : 'unknown'
}

/** `launchctl list` rows by label: the pid when running (null for `-`) and the last exit status. */
export function parseLaunchctlList(
  output: string
): Map<string, { pid: number | null; status: number | null }> {
  const rows = new Map<string, { pid: number | null; status: number | null }>()
  for (const line of output.split(/\r?\n/)) {
    const match = /^\s*(-|\d+)\s+(-?\d+|-)\s+(\S+)\s*$/.exec(line)
    if (match) {
      rows.set(match[3]!, {
        pid: match[1] === '-' ? null : Number(match[1]),
        status: match[2] === '-' ? null : Number(match[2])
      })
    }
  }
  return rows
}

/** `systemctl is-active a b` prints one state per unit, in order. */
export function parseSystemctlIsActive(
  output: string,
  units: readonly string[]
): Map<string, string> {
  const states = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  return new Map(units.map((unit, index) => [unit, states[index] ?? 'unknown']))
}
