import { useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { findWorktreeById } from '@/store/github/refresh/worktree-refresh'
import { translateLocalExecutionHostLabel } from '@/runtime/hosts/display/execution-host-label'
import { revealDashboardAgent } from '../../dashboard/navigation/reveal-dashboard-agent'
import { parsePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import type { LocalTeamSessionRow } from '../../../../../shared/local-team-usage/local-team-usage-types'
import type { AgentFleet } from './session-panel-agent-fleet'
import { buildProcessFlows } from './process-flow/process-flow-model'
import { processFlowAgents, processFlowTerminals } from './process-flow/process-flow-agents'
import type { ProcessFlowReveal } from './process-flow/process-flow-types'
import { useProcessMap } from './use-process-map'
import { useSessionPanelFocus } from './use-session-panel-focus'
import { useNativeChatToolCalls } from './native-chat-session-tool-calls'
import { ProcessFlowView } from './process-flow/ProcessFlowView'

/**
 * The Flows card while it is switched on. Its own component so that switching it off unmounts
 * the process-map poll, the focused chat's tool calls and the per-tick flow rebuild with it.
 */
export function NativeChatSessionProcessFlows({
  fleet,
  runs,
  now
}: {
  fleet: AgentFleet
  runs: readonly LocalTeamSessionRow[]
  now: number
}): React.JSX.Element {
  const t = useTranslate()
  const processMap = useProcessMap()
  const focus = useSessionPanelFocus()
  const focusedChatPane = focus.entry?.paneKey ?? null
  const focusedCalls = useNativeChatToolCalls(focus.entry?.source.sessionId ?? '')
  const flows = useMemo(() => {
    const state = useAppStore.getState()
    return buildProcessFlows({
      agents: processFlowAgents(
        fleet.busy,
        state,
        focusedChatPane ? { paneKey: focusedChatPane, calls: focusedCalls } : null
      ),
      runs,
      terminals: processMap ? processFlowTerminals(processMap.terminals, state) : [],
      machines: processMap?.machines ?? [],
      now,
      labels: {
        here: translateLocalExecutionHostLabel(),
        cloud: t('components.native-chat.sessionPanel.flow.cloud', 'Cloud'),
        models: t('components.native-chat.sessionPanel.flow.models', 'Local models')
      },
      t
    })
  }, [fleet, runs, processMap, focusedChatPane, focusedCalls, now, t])
  // The focused chat's flow, else the focused terminal's: what the tab you are on is doing.
  const focusFlowId = flows.find(
    (flow) => flow.reveal && flow.reveal.paneKey === (focusedChatPane ?? focus.paneKey)
  )?.id
  const revealPane = ({ paneKey, worktreeId }: ProcessFlowReveal): void => {
    const entry = fleet.busy.find((row) => row.paneKey === paneKey)?.entry
    const parsed = parsePaneKey(paneKey)
    const ownerWorktreeId = entry?.worktreeId ?? worktreeId
    const tabId = entry?.tabId ?? parsed?.tabId
    const worktree = ownerWorktreeId
      ? findWorktreeById(useAppStore.getState(), ownerWorktreeId)
      : null
    if (ownerWorktreeId && tabId && worktree) {
      revealDashboardAgent({
        repoId: worktree.repoId,
        worktreeId: ownerWorktreeId,
        tabId,
        leafId: parsed?.leafId ?? null
      })
    }
  }
  return <ProcessFlowView flows={flows} focusFlowId={focusFlowId ?? null} onReveal={revealPane} />
}
