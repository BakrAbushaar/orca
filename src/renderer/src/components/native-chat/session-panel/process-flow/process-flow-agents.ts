import type { AppState } from '@/store/types'
import { findWorktreeById } from '@/store/github/refresh/worktree-refresh'
import { getHostDisplayLabelOverrides } from '../../../../../../shared/execution-host/host-setting-overrides'
import { getWorktreeExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { formatAgentTypeLabel } from '../../../../../../shared/agent-status/presentation/agent-type-label'
import { sessionMenuHost } from '../../session-menu/native-chat-session-menu-hosts'
import type { AgentFleetRow } from '../session-panel-agent-fleet'
import type { ProcessMapTerminal } from '../../../../../../shared/process-map/process-map-types'
import type { ProcessFlowAgent, ProcessFlowTerminal } from './process-flow-types'
import type { AgentJournalRenderItem } from '../../../../../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentStatusEntry } from '../../../../../../shared/agent-status/contracts/agent-status-types'

/** This computer's terminals as flow inputs, minus agent panes (those are agent flows already). */
export function processFlowTerminals(
  terminals: readonly ProcessMapTerminal[],
  state: AppState
): ProcessFlowTerminal[] {
  const agentPanes = new Set<string>()
  for (const entry of state.agentStatusByPaneKey.values()) {
    agentPanes.add(entry.paneKey)
  }
  return terminals
    .filter((terminal) => !terminal.paneKey || !agentPanes.has(terminal.paneKey))
    .map((terminal) => ({
      ...terminal,
      workspace: terminal.worktreeId
        ? (findWorktreeById(state, terminal.worktreeId)?.displayName ?? null)
        : null
    }))
}

// Agents whose model runs on the local model server rather than a provider's cloud.
const LOCAL_MODEL_AGENTS: ReadonlySet<string> = new Set(['hermes'])

/**
 * The fleet's busy rows as flow inputs: where each agent runs, its workspace and its model. The
 * focused chat brings its journal calls, and joins even between turns so its last turn shows.
 */
export function processFlowAgents(
  rows: readonly AgentFleetRow[],
  state: AppState,
  focus: { paneKey: string; calls: readonly AgentJournalRenderItem[] } | null = null
): ProcessFlowAgent[] {
  const hostLabelOverrides = getHostDisplayLabelOverrides(state.settings)
  const agents = rows.map(({ entry, needsYou }) =>
    toFlowAgent(entry, needsYou, true, state, hostLabelOverrides)
  )
  if (!focus) {
    return agents
  }
  const focused = agents.find((agent) => agent.paneKey === focus.paneKey)
  if (focused) {
    focused.turnCalls = focus.calls
    return agents
  }
  const status = state.agentStatusByPaneKey.get(focus.paneKey)
  if (status && focus.calls.length > 0) {
    agents.unshift({
      ...toFlowAgent(status, false, false, state, hostLabelOverrides),
      turnCalls: focus.calls
    })
  }
  return agents
}

function toFlowAgent(
  entry: AgentStatusEntry,
  needsYou: boolean,
  working: boolean,
  state: AppState,
  hostLabelOverrides: ReturnType<typeof getHostDisplayLabelOverrides>
): ProcessFlowAgent {
  const worktree = entry.worktreeId ? findWorktreeById(state, entry.worktreeId) : null
  const repo = worktree ? state.repos.find((each) => each.id === worktree.repoId) : undefined
  const hostId = worktree ? getWorktreeExecutionHostId(worktree, repo) : null
  const host = sessionMenuHost(hostId, {
    runtimeEnvironments: state.runtimeEnvironments,
    sshTargetLabels: state.sshTargetLabels,
    hostLabelOverrides
  })
  return {
    paneKey: entry.paneKey,
    needsYou,
    agentLabel: formatAgentTypeLabel(entry.agentType),
    workspace: worktree?.displayName ?? null,
    host: host.kind === 'local' || !hostId ? null : { id: hostId, label: host.label ?? hostId },
    model: entry.model ?? null,
    thinksOn: entry.agentType && LOCAL_MODEL_AGENTS.has(entry.agentType) ? 'models' : 'cloud',
    prompt: entry.prompt,
    toolName: entry.toolName,
    toolInput: entry.toolInput,
    interactivePrompt: entry.interactivePrompt,
    stateStartedAt: entry.stateStartedAt,
    subagents: entry.subagents?.length ?? 0,
    working
  }
}
