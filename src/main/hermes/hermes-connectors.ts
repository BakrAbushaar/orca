// A Hermes profile's own connectors for the Session tab: the MCP servers in its config.yaml and
// the SSH hosts its terminal can reach by name. Hermes keeps both itself, so Orca reads, never writes.
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import type {
  HermesConnectorsResult,
  HermesMcpServerSummary,
  SshHostSummary
} from '../../shared/hermes/hermes-connectors-types'
import { getHermesHome, resolveHermesActiveProfileHome } from './hermes-default-home'
import { parseHermesConfig } from './hermes-config-yaml'

const MAX_SERVERS = 50
const MAX_HOSTS = 100

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const stringsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

const quoted = (word: string): string => (/\s/u.test(word) ? `"${word}"` : word)

/** The host an `ssh` argument list connects to: the first word that is no option or option value. */
function sshTarget(args: readonly string[]): string | undefined {
  const valued = new Set('BbcDEeFIiJLlmOoPpQRSWw'.split(''))
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    if (arg.startsWith('-')) {
      if (arg.length === 2 && valued.has(arg[1]!)) {
        i++
      }
      continue
    }
    const at = arg.lastIndexOf('@')
    return at !== -1 ? arg.slice(at + 1) : arg
  }
  return undefined
}

export function hermesMcpServersOf(config: Record<string, unknown>): HermesMcpServerSummary[] {
  const servers = config.mcp_servers
  if (!isRecord(servers)) {
    return []
  }
  const out: HermesMcpServerSummary[] = []
  for (const [name, raw] of Object.entries(servers)) {
    if (!isRecord(raw) || out.length >= MAX_SERVERS) {
      continue
    }
    const enabled = raw.enabled !== false && raw.disabled !== true
    if (typeof raw.url === 'string') {
      out.push({ name, transport: 'http', detail: raw.url, enabled })
      continue
    }
    if (typeof raw.command !== 'string') {
      continue
    }
    const args = stringsOf(raw.args)
    const program = basename(raw.command).replace(/\.exe$/iu, '')
    const viaSsh = program === 'ssh' ? sshTarget(args) : undefined
    out.push({
      name,
      transport: 'command',
      detail: [raw.command, ...args].map(quoted).join(' '),
      enabled,
      ...(viaSsh ? { viaSsh } : {})
    })
  }
  return out
}

/** Named hosts from an OpenSSH config; wildcard patterns name no machine and are left out. */
export function sshHostsOf(text: string): SshHostSummary[] {
  const hosts: SshHostSummary[] = []
  let current: SshHostSummary[] = []
  for (const rawLine of text.split(/\r?\n/u)) {
    const line = rawLine.replace(/#.*$/u, '').trim()
    const match = /^([^\s=]+)\s*=?\s*(.+)$/u.exec(line)
    if (!match) {
      continue
    }
    const key = match[1]!.toLowerCase()
    const value = match[2]!.trim()
    if (key === 'host') {
      current = value
        .split(/\s+/u)
        .filter((alias) => !/[*?!]/u.test(alias))
        .map((alias) => ({ alias }))
      for (const host of current) {
        if (hosts.length < MAX_HOSTS && !hosts.some((known) => known.alias === host.alias)) {
          hosts.push(host)
        }
      }
    } else if (key === 'match') {
      current = []
    } else if (key === 'hostname' || key === 'user') {
      for (const host of current) {
        const stored = hosts.find((known) => known.alias === host.alias)
        if (stored && key === 'hostname') {
          stored.hostName ??= value
        } else if (stored) {
          stored.user ??= value
        }
      }
    }
  }
  return hosts
}

export async function readHermesConnectors(
  env: NodeJS.ProcessEnv = process.env,
  homeDir: string = homedir()
): Promise<HermesConnectorsResult> {
  try {
    const profileHome = await resolveHermesActiveProfileHome(getHermesHome(env, homeDir))
    const configPath = join(profileHome, 'config.yaml')
    const content = await readFile(configPath, 'utf-8').catch(() => null)
    if (content === null) {
      return { status: 'not-found' }
    }
    const parsed = parseHermesConfig(content)
    if (!parsed.ok) {
      return { status: 'error', error: parsed.detail }
    }
    const sshText = await readFile(join(homeDir, '.ssh', 'config'), 'utf-8').catch(() => '')
    return {
      status: 'ok',
      profile: basename(dirname(profileHome)) === 'profiles' ? basename(profileHome) : 'default',
      configPath,
      mcpServers: hermesMcpServersOf(parsed.config),
      sshHosts: sshHostsOf(sshText)
    }
  } catch (error) {
    return { status: 'error', error: error instanceof Error ? error.message : String(error) }
  }
}
