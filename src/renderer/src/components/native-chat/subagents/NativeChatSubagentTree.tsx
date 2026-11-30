import { useState } from 'react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import {
  subagentEntryDetail,
  subagentEntryRunsOn,
  subagentRoleLabel
} from '../../../../../shared/native-chat/transcript/subagents/native-chat-subagent-entry-detail'
import { formatSubagentTokens } from '../../../../../shared/native-chat/transcript/subagents/native-chat-subagent-group-header'
import { normalizeSubagentState } from '../../../../../shared/native-chat/transcript/subagents/native-chat-subagent-summary'
import type { NativeChatSubagentEntry } from '../../../../../shared/native-chat/native-chat-types'
import { sayNativeChatSessionOptionTranslated as sayOption } from '../session/options/controls/native-chat-session-option-labels-text'
import { NativeChatSubagentStatusIcon } from './NativeChatSubagentStatusIcon'
import { sayNativeChatSubagentGroupTranslated as say } from './native-chat-subagent-group-words-text'

// Like a CLI's agent tree: the newest rows stay in view, older ones fold behind "+N more agents".
const SHOWN_ROWS = 6

function TreeRow({
  agent,
  last,
  onOpen
}: {
  agent: NativeChatSubagentEntry
  last: boolean
  onOpen?: (agentId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const state = normalizeSubagentState(agent.state)
  const role = subagentRoleLabel(agent.agentType)
  // While it works: model · effort · the tool it runs. Once settled: what it said last.
  const doing = subagentEntryDetail(agent)
  const second = [subagentEntryRunsOn(agent, sayOption), doing].filter(Boolean).join(' · ')
  const content = (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <span aria-hidden className="shrink-0 font-mono text-chat-foreground-faint">
          {last ? '└─' : '├─'}
        </span>
        <NativeChatSubagentStatusIcon state={state} />
        <span className="min-w-16 truncate font-medium text-chat-foreground-strong">
          {agent.label}
        </span>
        {role ? (
          <span className="min-w-0 shrink-[4] truncate text-chat-foreground-faint">{` · ${role}`}</span>
        ) : null}
        {typeof agent.tokens === 'number' ? (
          <span className="ml-auto shrink-0 pl-2 tabular-nums text-chat-foreground-faint">
            {say('tokens', { value0: formatSubagentTokens(agent.tokens) })}
          </span>
        ) : null}
      </span>
      {second ? (
        <span className="flex min-w-0 items-center gap-1.5 text-chat-foreground-faint">
          <span aria-hidden className="shrink-0 font-mono">
            {last ? '   └' : '│  └'}
          </span>
          <span
            className={cn('min-w-0 truncate', state === 'failed' && 'text-destructive')}
            title={second}
          >
            {second}
          </span>
        </span>
      ) : null}
    </>
  )
  return (
    <li className="min-w-0">
      {onOpen ? (
        <button
          type="button"
          className="-mx-1 flex w-[calc(100%+0.5rem)] min-w-0 flex-col items-stretch gap-0.5 rounded-md px-1 py-0.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t('components.native-chat.backgroundTasks.openAgent', 'Open {{value0}}', {
            value0: agent.label
          })}
          onClick={() => onOpen(agent.id)}
        >
          {content}
        </button>
      ) : (
        <div className="flex min-w-0 flex-col gap-0.5 py-0.5">{content}</div>
      )}
    </li>
  )
}

/** A turn's subagents as a tree: each one's name, role and tokens, then its model, effort and
 *  the tool it is running (or its result) on the line under it. */
export function NativeChatSubagentTree({
  agents,
  onOpen
}: {
  agents: readonly NativeChatSubagentEntry[]
  onOpen?: (agentId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [showAll, setShowAll] = useState(false)
  const hidden = showAll ? 0 : Math.max(0, agents.length - SHOWN_ROWS)
  const shown = hidden > 0 ? agents.slice(hidden) : agents
  return (
    <ul className="flex min-w-0 flex-col text-sm">
      {hidden > 0 ? (
        <li>
          <button
            type="button"
            className="flex items-center gap-1.5 rounded-md py-0.5 text-chat-foreground-faint outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => setShowAll(true)}
          >
            <span aria-hidden className="font-mono">
              ├─
            </span>
            {t('components.native-chat.subagentTree.more', '… +{{count}} more agents', {
              count: hidden
            })}
          </button>
        </li>
      ) : null}
      {shown.map((agent, index) => (
        <TreeRow key={agent.id} agent={agent} last={index === shown.length - 1} onOpen={onOpen} />
      ))}
    </ul>
  )
}
