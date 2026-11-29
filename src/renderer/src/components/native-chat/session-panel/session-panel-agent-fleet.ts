import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import type { AgentDotState } from '../../../../../shared/agent-dot-state'
import { resolveAgentRowState } from '../../../../../shared/agent-status/presentation/agent-row-decay-state'
import { agentRowDisplayDotState } from '../../../../../shared/agent-row-dot-state'

/** Waiting on the user: a question, a permission prompt or a blocked turn. */
const NEEDS_YOU: ReadonlySet<AgentDotState> = new Set(['waiting', 'blocked', 'permission'])
const WORKING: ReadonlySet<AgentDotState> = new Set(['working', 'monitoring'])

export type AgentFleetRow = {
  paneKey: string
  entry: AgentStatusEntry
  dot: AgentDotState
  needsYou: boolean
}

export type AgentFleet = {
  working: number
  needsYou: number
  done: number
  /** Agents that need the user first, then the ones working; longest in that state first. */
  busy: AgentFleetRow[]
}

/** Every agent's live state at a glance: counts plus the agents that are busy right now. */
export function summarizeAgentFleet(entries: Iterable<AgentStatusEntry>, now: number): AgentFleet {
  let done = 0
  const busy: AgentFleetRow[] = []
  for (const entry of entries) {
    // A slept pane is put away on purpose; it isn't working or waiting.
    if (entry.paneSleep) {
      continue
    }
    // A status that went silent past the freshness window reads as idle, as on the sidebar.
    const dot = agentRowDisplayDotState({ state: resolveAgentRowState(entry, now, false), entry })
    if (NEEDS_YOU.has(dot) || WORKING.has(dot)) {
      busy.push({ paneKey: entry.paneKey, entry, dot, needsYou: NEEDS_YOU.has(dot) })
    } else if (dot === 'done') {
      done += 1
    }
  }
  busy.sort(
    (a, b) =>
      Number(b.needsYou) - Number(a.needsYou) || a.entry.stateStartedAt - b.entry.stateStartedAt
  )
  const needsYou = busy.filter((row) => row.needsYou).length
  return { working: busy.length - needsYou, needsYou, done, busy }
}
