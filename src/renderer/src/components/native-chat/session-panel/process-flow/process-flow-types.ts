import type { Translate } from '@/i18n/use-translate'
import type { LocalTeamSessionRow } from '../../../../../../shared/local-team-usage/local-team-usage-types'
import type { ProcessMapMachine } from '../../../../../../shared/process-map/process-map-types'
import type { AgentJournalRenderItem } from '../../../../../../shared/agent-session/journal/agent-session-journal-types'

/** `here` is this computer, `cloud` the provider APIs, `models` the local model server; hosts are `host:<id>`. */
export type ProcessFlowColumnId =
  | 'here'
  | 'cloud'
  | 'models'
  | `host:${string}`
  /** A subagent's own lane, beside the chat that spawned it. */
  | `agent:${string}`

export type ProcessFlowColumn = { id: ProcessFlowColumnId; label: string }

export type ProcessFlowStepState = 'done' | 'now' | 'next'
export type ProcessFlowTone = 'live' | 'attention'

export type ProcessFlowStep = {
  id: string
  column: ProcessFlowColumnId
  title: string
  detail: string
  state: ProcessFlowStepState
  tone: ProcessFlowTone
  facts: readonly (readonly [label: string, value: string])[]
  note?: string
  /** The link the edge into this step crosses ("Claude API", "HTTP", "SSH"); unlabelled when absent. */
  hop?: string
}

export type ProcessFlow = {
  id: string
  label: string
  tone: ProcessFlowTone
  columns: ProcessFlowColumn[]
  steps: ProcessFlowStep[]
  /** The pane a click on a step reveals, when the flow belongs to one. */
  reveal?: ProcessFlowReveal
}

export type ProcessFlowReveal = { paneKey: string; worktreeId?: string }

/** A terminal running something other than its idle shell. */
export type ProcessFlowTerminal = {
  sessionId: string
  paneKey?: string
  worktreeId?: string
  workspace: string | null
  title: string
  cwd: string
  program: string
  command: string
  sshTarget: string | null
  sshUser: string | null
  sshRemoteCommand: string | null
}

export type ProcessFlowAgent = {
  paneKey: string
  needsYou: boolean
  agentLabel: string
  workspace: string | null
  /** Where the agent process runs; null is this computer. */
  host: { id: string; label: string } | null
  model: string | null
  /** Hermes and other local-model agents think on the model server, the rest in the cloud. */
  thinksOn: 'cloud' | 'models'
  prompt: string
  toolName?: string
  toolInput?: string
  interactivePrompt?: string
  stateStartedAt: number
  subagents: number
  /** False for the focused chat between turns: its last turn is drawn finished. */
  working: boolean
  /** The chat's journal tool calls, when it is a native chat: the turn is drawn call by call. */
  turnCalls?: readonly AgentJournalRenderItem[]
}

export type ProcessFlowInput = {
  agents: readonly ProcessFlowAgent[]
  runs: readonly LocalTeamSessionRow[]
  terminals?: readonly ProcessFlowTerminal[]
  machines?: readonly ProcessMapMachine[]
  now: number
  labels: { here: string; cloud: string; models: string }
  t: Translate
  /** What the model server reports loaded; filled from the machine checks. */
  loadedModel?: string | null
}
