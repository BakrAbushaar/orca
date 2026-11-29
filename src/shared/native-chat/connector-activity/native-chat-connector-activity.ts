// What a chat's agent reached outside the workspace, read from its own tool calls: the MCP servers
// it called and the machines it opened a shell on over SSH. Agents that keep their own MCP list
// (Hermes) report no connectors to Orca, so their calls are the only trace of them.
import type { AgentJournalRenderItem } from '../../agent-session/journal/agent-session-journal-types'

export type ConnectorActivityEntry = {
  /** MCP server name, or the SSH host as the command named it. */
  name: string
  count: number
  failed: number
  lastAt: number
  /** The latest call: an MCP tool name, or the SSH command line. */
  last: string
  running: boolean
}

export type ConnectorActivity = {
  mcp: ConnectorActivityEntry[]
  ssh: ConnectorActivityEntry[]
}

export const EMPTY_CONNECTOR_ACTIVITY: ConnectorActivity = { mcp: [], ssh: [] }

// `mcp__server__tool` (Claude, Codex) or `mcp_server_tool` (Hermes); the server in Hermes' form
// can hold underscores, so a known server name decides where it ends.
const DOUBLE_MCP = /^mcp__(.+?)__(.+)$/u
const SINGLE_MCP = /^mcp_(.+)$/u

export function mcpServerOfTool(
  name: string,
  knownServers: readonly string[] = []
): { server: string; tool: string } | null {
  const double = DOUBLE_MCP.exec(name)
  if (double) {
    return { server: double[1]!, tool: double[2]! }
  }
  const single = SINGLE_MCP.exec(name)
  if (!single) {
    return null
  }
  const rest = single[1]!
  // Tool names carry the server name with anything but letters, digits and `_` replaced by `_`.
  const known = [...knownServers]
    .sort((a, b) => b.length - a.length)
    .find((server) => {
      const prefix = server.replace(/[^\w]/gu, '_')
      return rest === prefix || rest.startsWith(`${prefix}_`)
    })
  if (known) {
    return { server: known, tool: rest.slice(known.length + 1) || rest }
  }
  const cut = rest.indexOf('_')
  return cut > 0 ? { server: rest.slice(0, cut), tool: rest.slice(cut + 1) } : null
}

// ssh options that take a value, so the value is never read as the host.
const SSH_VALUE_OPTIONS = new Set('BbcDEeFIiJLlmOoPpQRSWw'.split(''))
const SHELL_SPLIT = /\s*(?:&&|\|\||[;|&\n(]|\$\()\s*/u
const WRAPPERS = new Set(['sudo', 'env', 'time', 'nohup', 'exec', 'command', 'timeout'])

function words(segment: string): string[] {
  return (segment.match(/"[^"]*"|'[^']*'|\S+/gu) ?? []).map((word) =>
    word.replace(/^["']|["']$/gu, '')
  )
}

function sshHostOf(args: readonly string[]): string | null {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    if (arg === '--') {
      return args[i + 1] ?? null
    }
    if (arg.startsWith('-')) {
      // `-p22` carries its value; `-p 22` takes the next word.
      const flag = arg.slice(1)
      const last = flag.at(-1)
      if (flag.length === 1 && last && SSH_VALUE_OPTIONS.has(last)) {
        i++
      }
      continue
    }
    return arg
  }
  return null
}

function copyHostOf(args: readonly string[]): string | null {
  // scp/rsync/sftp: the first `host:path` (or bare `host` for sftp) after the options.
  for (const arg of args) {
    if (arg.startsWith('-')) {
      continue
    }
    const colon = arg.indexOf(':')
    if (colon > 0 && !/^[A-Za-z]:[\\/]/u.test(arg)) {
      return arg.slice(0, colon)
    }
  }
  return null
}

function hostName(raw: string): string {
  // user@host keeps the host; a Windows path never reaches here.
  const at = raw.lastIndexOf('@')
  return at !== -1 ? raw.slice(at + 1) : raw
}

/** The machines a shell command line opens SSH to, in order, without repeats. */
export function sshHostsOfCommand(command: string): string[] {
  const hosts: string[] = []
  for (const segment of command.split(SHELL_SPLIT)) {
    const parts = words(segment)
    while (parts.length > 0 && (WRAPPERS.has(parts[0]!) || /^\w+=/u.test(parts[0]!))) {
      parts.shift()
    }
    const program = parts[0]?.replace(/^.*[\\/]/u, '').replace(/\.exe$/iu, '')
    const args = parts.slice(1)
    const raw =
      program === 'ssh'
        ? sshHostOf(args)
        : program === 'scp' || program === 'rsync'
          ? copyHostOf(args)
          : program === 'sftp'
            ? (copyHostOf(args) ?? sshHostOf(args))
            : null
    const host = raw ? hostName(raw) : null
    if (host && /^[\w.-]+$/u.test(host) && !hosts.includes(host)) {
      hosts.push(host)
    }
  }
  return hosts
}

function commandOf(input: unknown): string | null {
  if (typeof input === 'string') {
    return input
  }
  if (input && typeof input === 'object') {
    const record = input as Record<string, unknown>
    for (const key of ['command', 'cmd', 'script']) {
      const value = record[key]
      if (typeof value === 'string') {
        return value
      }
      if (Array.isArray(value) && value.every((part) => typeof part === 'string')) {
        return value.join(' ')
      }
    }
  }
  return null
}

const SHELL_TOOLS = new Set([
  'terminal',
  'bash',
  'shell',
  'execute',
  'exec_command',
  'run_command',
  'local_shell',
  'powershell',
  'Bash',
  'PowerShell'
])

function note(
  into: Map<string, ConnectorActivityEntry>,
  name: string,
  item: AgentJournalRenderItem,
  last: string,
  state: string
): void {
  const previous = into.get(name)
  const lastAt = item.observedAt
  const newer = !previous || lastAt >= previous.lastAt
  into.set(name, {
    name,
    count: (previous?.count ?? 0) + 1,
    failed: (previous?.failed ?? 0) + (state === 'failed' ? 1 : 0),
    lastAt: newer ? lastAt : previous.lastAt,
    last: newer ? last : previous.last,
    running: newer ? state === 'running' : previous.running
  })
}

const byLatest = (a: ConnectorActivityEntry, b: ConnectorActivityEntry): number =>
  b.lastAt - a.lastAt

/** Each MCP server and SSH host the chat's tool calls reached, newest first. */
export function summarizeConnectorActivity(
  items: readonly AgentJournalRenderItem[],
  knownServers: readonly string[] = []
): ConnectorActivity {
  const mcp = new Map<string, ConnectorActivityEntry>()
  const ssh = new Map<string, ConnectorActivityEntry>()
  for (const item of items) {
    const body = item.body
    if (body.kind !== 'tool-call') {
      continue
    }
    const server = mcpServerOfTool(body.name, knownServers)
    if (server) {
      note(mcp, server.server, item, server.tool, body.state)
      continue
    }
    if (!SHELL_TOOLS.has(body.name)) {
      continue
    }
    const command = commandOf(body.input)
    if (!command) {
      continue
    }
    for (const host of sshHostsOfCommand(command)) {
      note(ssh, host, item, command, body.state)
    }
  }
  if (mcp.size === 0 && ssh.size === 0) {
    return EMPTY_CONNECTOR_ACTIVITY
  }
  return { mcp: [...mcp.values()].sort(byLatest), ssh: [...ssh.values()].sort(byLatest) }
}

/** Equal when nothing a reader shows changed, so a streamed reply's text doesn't re-render the tab. */
export function sameConnectorActivity(a: ConnectorActivity, b: ConnectorActivity): boolean {
  const same = (x: ConnectorActivityEntry[], y: ConnectorActivityEntry[]): boolean =>
    x.length === y.length &&
    x.every((entry, i) => {
      const other = y[i]!
      return (
        entry.name === other.name &&
        entry.count === other.count &&
        entry.failed === other.failed &&
        entry.lastAt === other.lastAt &&
        entry.last === other.last &&
        entry.running === other.running
      )
    })
  return same(a.mcp, b.mcp) && same(a.ssh, b.ssh)
}
