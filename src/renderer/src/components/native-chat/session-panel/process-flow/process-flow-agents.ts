import type { AppState } from '@/store/types'
import { findWorktreeById } from '@/store/github/refresh/worktree-refresh'
import { getHostDisplayLabelOverrides } from '../../../../../../shared/execution-host/host-setting-overrides'
import { getWorktreeExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { formatAgentTypeLabel } from '../../../../../../shared/agent-status/presentation/agent-type-label'
import { sessionMenuHost } from '../../session-menu/native-chat-session-menu-hosts'
import type { AgentFleetRow } from '../session-panel-agent-fleet'
import type { ProcessFlowAgent } from './process-flow-types'

// Agents whose model runs on the local model server rather than a provider's cloud.
const LOCAL_MODEL_AGENTS: ReadonlySet<string> = new Set(['hermes'])

/** The fleet's busy rows as flow inputs: where each agent runs, its workspace and its model. */
export function processFlowAgents(
  rows: readonly AgentFleetRow[],
  state: AppState
): ProcessFlowAgent[] {
  const hostLabelOverrides = getHostDisplayLabelOverrides(state.settings)
  return rows.map(({ entry, needsYou }) => {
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
      subagents: entry.subagents?.length ?? 0
    }
  })
}
