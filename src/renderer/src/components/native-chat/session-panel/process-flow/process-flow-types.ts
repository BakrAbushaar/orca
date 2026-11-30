import type { Translate } from '@/i18n/use-translate'
import type { LocalTeamSessionRow } from '../../../../../../shared/local-team-usage/local-team-usage-types'

/** `here` is this computer, `cloud` the provider APIs, `models` the local model server; hosts are `host:<id>`. */
export type ProcessFlowColumnId = 'here' | 'cloud' | 'models' | `host:${string}`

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
}

export type ProcessFlow = {
  id: string
  label: string
  tone: ProcessFlowTone
  columns: ProcessFlowColumn[]
  steps: ProcessFlowStep[]
  /** The agent pane a click on a step reveals, when the flow belongs to one. */
  paneKey?: string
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
}

export type ProcessFlowInput = {
  agents: readonly ProcessFlowAgent[]
  runs: readonly LocalTeamSessionRow[]
  now: number
  labels: { here: string; cloud: string; models: string }
  t: Translate
}
