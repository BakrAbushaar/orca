import { useEffect, useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { useNow } from '@/lib/window-activity/use-now'
import { findWorktreeById } from '@/store/github/refresh/worktree-refresh'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { AgentStateDot, agentStateLabel } from '@/components/agent/status/AgentStateDot'
import { revealDashboardAgent } from '../../dashboard/navigation/reveal-dashboard-agent'
import { agentTypeToIconAgent } from '../../../../../shared/agent-status/presentation/agent-type-icon-agent'
import { formatAgentTypeLabel } from '../../../../../shared/agent-status/presentation/agent-type-label'
import { parsePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import { formatSessionElapsed } from './session-panel-format'
import { summarizeAgentFleet, type AgentFleetRow } from './session-panel-agent-fleet'
import type { LocalTeamSessionRow } from '../../../../../shared/local-team-usage/local-team-usage-types'
import { localTeamRunning } from './session-panel-local-team'
import { useLocalTeamSummary } from './use-local-team-summary'
import { translateLocalExecutionHostLabel } from '@/runtime/hosts/display/execution-host-label'
import { buildProcessFlows } from './process-flow/process-flow-model'
import { processFlowAgents, processFlowTerminals } from './process-flow/process-flow-agents'
import type { ProcessFlowReveal } from './process-flow/process-flow-types'
import { useProcessMap } from './use-process-map'
import { useSessionPanelFocus } from './use-session-panel-focus'
import { useNativeChatToolCalls } from './native-chat-session-tool-calls'
import { ProcessFlowView } from './process-flow/ProcessFlowView'

const SHOWN_ROWS = 6
// The hermes-team MCP server's tools; a chat calling one is waiting on a local bot.
const LOCAL_TEAM_TOOL = 'hermes-team'
const NO_RUNS: LocalTeamSessionRow[] = []

const readAgentStatuses = () => useAppStore.getState().agentStatusByPaneKey.values()

/** Bumps whenever any agent's status changes; the store's own change feed, not a poll. */
function useAgentStatusRevision(): number {
  const projection = useAppStore((state) => state.agentStatusByPaneKey.projection)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let frame: number | null = null
    // Tool pings can arrive in bursts; one render per frame is plenty for a summary.
    const stop = projection.subscribeChanges(() => {
      frame ??= requestAnimationFrame(() => {
        frame = null
        setRevision((value) => value + 1)
      })
    })
    return () => {
      stop()
      if (frame !== null) {
        cancelAnimationFrame(frame)
      }
    }
  }, [projection])
  return revision
}

function AgentFleetRowItem({ row, now }: { row: AgentFleetRow; now: number }): React.JSX.Element {
  const t = useTranslate()
  const { entry } = row
  const worktreeId = entry.worktreeId
  const worktree = useAppStore((state) => {
    const found = worktreeId ? findWorktreeById(state, worktreeId) : null
    return found ? `${found.repoId}\0${found.displayName}` : null
  })
  const [repoId, workspaceName] = worktree ? worktree.split('\0') : [null, null]
  const tabId = entry.tabId
  const canOpen = Boolean(worktreeId && tabId && repoId)
  const detail = row.needsYou
    ? (entry.interactivePrompt ?? agentStateLabel(row.dot, t))
    : entry.toolName
      ? `${entry.toolName}${entry.toolInput ? ` · ${entry.toolInput}` : ''}`
      : agentStateLabel(row.dot, t)
  return (
    <li>
      <button
        type="button"
        disabled={!canOpen}
        className="flex w-full min-w-0 items-center gap-2 rounded-sm px-1 py-1 text-left text-xs outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:hover:bg-transparent"
        title={detail}
        onClick={() => {
          if (worktreeId && tabId && repoId) {
            revealDashboardAgent({
              repoId,
              worktreeId,
              tabId,
              leafId: parsePaneKey(entry.paneKey)?.leafId ?? null
            })
          }
        }}
      >
        <AgentStateDot state={row.dot} size="sm" title={null} />
        <AgentIcon agent={agentTypeToIconAgent(entry.agentType)} size={12} />
        <span className="min-w-0 flex-1 truncate">
          <span className="text-foreground">
            {workspaceName ?? formatAgentTypeLabel(entry.agentType)}
          </span>
          <span className="text-muted-foreground"> · {detail}</span>
        </span>
        <span className="shrink-0 tabular-nums text-muted-foreground">
          {formatSessionElapsed(now - entry.stateStartedAt)}
        </span>
      </button>
    </li>
  )
}

function LocalTeamRunRowItem({
  run,
  now
}: {
  run: LocalTeamSessionRow
  now: number
}): React.JSX.Element {
  const t = useTranslate()
  const detail =
    run.title ?? t('components.native-chat.sessionPanel.localTeamRun', 'local bot on the Mac')
  return (
    <li
      data-native-chat-session-local-run=""
      className="flex min-w-0 items-center gap-2 px-1 py-1 text-xs"
      title={run.model ? `${detail} · ${run.model}` : detail}
    >
      <AgentStateDot state="working" size="sm" title={null} />
      <AgentIcon agent="hermes" size={12} />
      <span className="min-w-0 flex-1 truncate">
        <span className="text-foreground">{run.profile}</span>
        <span className="text-muted-foreground"> · {detail}</span>
      </span>
      <span className="shrink-0 tabular-nums text-muted-foreground">
        {formatSessionElapsed(now - run.startedAt * 1000)}
      </span>
    </li>
  )
}

/** How many agents are working or waiting on you across every workspace, and which ones. */
export function NativeChatSessionAgentsSection(): React.JSX.Element {
  const t = useTranslate()
  const revision = useAgentStatusRevision()
  // A slow tick keeps stale statuses decaying; while anything runs, rows tick each second.
  const slow = useNow(30_000)
  const { anyBusy, waitingOnBot } = useMemo(
    () => {
      const busy = summarizeAgentFleet(readAgentStatuses(), slow).busy
      return {
        anyBusy: busy.length > 0,
        waitingOnBot: busy.some((row) => row.entry.toolName?.includes(LOCAL_TEAM_TOOL) ?? false)
      }
    },
    // The status map is read live; the revision is what changes when it does.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [revision, slow]
  )
  const localTeam = useLocalTeamSummary(waitingOnBot)
  const runs = useMemo(
    () => (localTeam ? localTeamRunning(localTeam, slow) : NO_RUNS),
    [localTeam, slow]
  )
  const fast = useNow(1_000, anyBusy || runs.length > 0)
  const now = anyBusy || runs.length > 0 ? fast : slow
  const fleet = useMemo(
    () => summarizeAgentFleet(readAgentStatuses(), now),
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [revision, now]
  )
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
  const shownRuns = runs.slice(0, Math.max(0, SHOWN_ROWS - Math.min(fleet.busy.length, SHOWN_ROWS)))
  const hidden = fleet.busy.length + runs.length - SHOWN_ROWS
  return (
    <section data-native-chat-session-agents="" className="space-y-2 px-3 py-2.5">
      <ProcessFlowView flows={flows} focusFlowId={focusFlowId ?? null} onReveal={revealPane} />
      <h3 className="flex items-baseline justify-between gap-2 pt-1 text-sm">
        <span className="font-medium text-foreground">
          {t('components.native-chat.sessionPanel.agents', 'Agents')}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
          {t(
            'components.native-chat.sessionPanel.agentCounts',
            '{{working}} working · {{needsYou}} need you · {{done}} done',
            {
              working: String(fleet.working + runs.length),
              needsYou: String(fleet.needsYou),
              done: String(fleet.done)
            }
          )}
        </span>
      </h3>
      {fleet.busy.length > 0 || runs.length > 0 ? (
        <ul className="-mx-1">
          {fleet.busy.slice(0, SHOWN_ROWS).map((row) => (
            <AgentFleetRowItem key={row.paneKey} row={row} now={now} />
          ))}
          {shownRuns.map((run) => (
            <LocalTeamRunRowItem key={`${run.profile}:${run.id}`} run={run} now={now} />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t('components.native-chat.sessionPanel.agentsIdle', 'No agent is working right now.')}
        </p>
      )}
      {hidden > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('components.native-chat.sessionPanel.agentsMore', '+{{count}} more', {
            count: hidden
          })}
        </p>
      ) : null}
    </section>
  )
}
