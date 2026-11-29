/** One server from a Hermes profile's own `mcp_servers`, which Orca neither starts nor lists. */
export type HermesMcpServerSummary = {
  name: string
  transport: 'command' | 'http'
  /** The command line, or the URL. */
  detail: string
  enabled: boolean
  /** The SSH host a command server runs on, when it starts through `ssh`. */
  viaSsh?: string
}

/** A host alias from the user's SSH config: what the agent's terminal can reach by name. */
export type SshHostSummary = {
  alias: string
  hostName?: string
  user?: string
}

export type HermesConnectorsResult =
  | {
      status: 'ok'
      /** The profile's name ('default' for Hermes' root home). */
      profile: string
      configPath: string
      mcpServers: HermesMcpServerSummary[]
      sshHosts: SshHostSummary[]
    }
  | { status: 'not-found' }
  | { status: 'error'; error: string }
