export type ProcessMapItemState = 'up' | 'down' | 'unknown'

/** One thing a machine check found: a VM, a container, a service or an endpoint. */
export type ProcessMapItem = {
  kind: 'vm' | 'container' | 'service' | 'endpoint'
  id: string
  label: string
  state: ProcessMapItemState
  detail?: string
}

export type ProcessMapMachine = {
  id: string
  label: string
  /** Names a terminal's `ssh` may use for this machine: its ssh alias plus configured aliases. */
  sshNames: string[]
  /** Null when nothing was checked; false when every check failed to reach it. */
  reachable: boolean | null
  /** Set for the machine that serves local models; the model it has loaded, when it answered. */
  modelServer: { loadedModel: string | null } | null
  items: ProcessMapItem[]
  error?: string
}

/** A local terminal and the program running in it, read from the process table. */
export type ProcessMapTerminal = {
  sessionId: string
  paneKey?: string
  worktreeId?: string
  title: string
  cwd: string
  /** The deepest program under the terminal's shell; the shell itself when nothing runs. */
  program: string
  command: string
  /** The host a running `ssh` connects to, as typed (alias, host or IP), without the user. */
  sshTarget: string | null
  sshUser: string | null
  /** What `ssh` runs on the far side, when the command line names one. */
  sshRemoteCommand: string | null
}

export type ProcessMapResult = {
  configPath: string
  configured: boolean
  configError?: string
  machines: ProcessMapMachine[]
  terminals: ProcessMapTerminal[]
  checkedAt: number
}
