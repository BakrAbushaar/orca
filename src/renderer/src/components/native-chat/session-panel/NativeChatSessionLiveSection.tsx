import { useTranslate } from '@/i18n/use-translate'
import { useAgentStatus } from '@/runtime/agent-status/use-agent-status'
import { useNow } from '@/lib/window-activity/use-now'
import { AgentStateDot, agentStateLabel } from '@/components/agent/status/AgentStateDot'
import { resolveAgentRowState } from '../../../../../shared/agent-status/presentation/agent-row-decay-state'
import { agentRowDisplayDotState } from '../../../../../shared/agent-row-dot-state'
import { formatSessionElapsed } from './session-panel-format'

const BUSY_STATES = new Set(['working', 'monitoring', 'blocked', 'waiting', 'permission'])

/** What the chat's agent is doing right now, from the same live status the sidebar rows show. */
export function NativeChatSessionLiveSection({ paneKey }: { paneKey: string }): React.JSX.Element {
  const t = useTranslate()
  const entry = useAgentStatus(paneKey)
  // Seconds matter while the agent works; a resting chat only needs its age kept roughly current.
  const busy = entry ? BUSY_STATES.has(entry.state) : false
  const now = useNow(busy ? 1_000 : 30_000)
  if (!entry) {
    return (
      <section data-native-chat-session-live="" className="px-3 py-2.5">
        <h3 className="text-sm font-medium text-foreground">
          {t('components.native-chat.sessionPanel.live', 'Now')}
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {t(
            'components.native-chat.sessionPanel.liveUnknown',
            'Shows what the agent is doing once it reports.'
          )}
        </p>
      </section>
    )
  }
  // A chat has no terminal process, so a status that went silent reads as idle.
  const rowState = resolveAgentRowState(entry, now, false)
  const dot = agentRowDisplayDotState({ state: rowState, entry })
  const live = BUSY_STATES.has(dot)
  const failure = entry.mainAgent?.failure
  const tool = live && entry.toolName ? entry.toolName : null
  const turnStartedAt = live && entry.turnStartedAt ? entry.turnStartedAt : null
  return (
    <section data-native-chat-session-live="" className="space-y-1 px-3 py-2.5" aria-live="polite">
      <p className="flex min-w-0 items-center gap-2 text-sm">
        <AgentStateDot state={dot} title={null} />
        <span className="font-medium text-foreground">{agentStateLabel(dot, t)}</span>
        <span className="truncate text-xs text-muted-foreground tabular-nums">
          {t('components.native-chat.sessionPanel.forDuration', 'for {{duration}}', {
            duration: formatSessionElapsed(now - entry.stateStartedAt)
          })}
        </span>
      </p>
      {tool ? (
        <p className="truncate text-xs text-foreground" title={entry.toolInput ?? tool}>
          <span className="font-mono">{tool}</span>
          {entry.toolInput ? (
            <span className="text-muted-foreground"> · {entry.toolInput}</span>
          ) : null}
        </p>
      ) : null}
      {failure ? (
        <p className="text-xs text-destructive" title={failure.message ?? failure.error}>
          {failure.message ?? failure.error}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground tabular-nums">
        {entry.model ? <span className="truncate">{entry.model}</span> : null}
        {turnStartedAt ? (
          <span>
            {t('components.native-chat.sessionPanel.turnDuration', 'turn {{duration}}', {
              duration: formatSessionElapsed(now - turnStartedAt)
            })}
          </span>
        ) : null}
      </p>
    </section>
  )
}
