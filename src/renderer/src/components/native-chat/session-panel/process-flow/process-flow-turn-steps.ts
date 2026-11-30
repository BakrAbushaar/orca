import type { AgentJournalRenderItem } from '../../../../../../shared/agent-session/journal/agent-session-journal-types'
import { nativeChatToolCategory } from '../../../../../../shared/native-chat/tools/native-chat-tool-icon'
import { toolFilePath } from '../../../../../../shared/native-chat/tools/native-chat-tool-summary'
import { toolStepText } from './process-flow-step-text'
import type { ProcessFlowColumnId, ProcessFlowInput, ProcessFlowStep } from './process-flow-types'

// Enough to follow a turn at a glance; earlier calls fold into one step.
const SHOWN_CALLS = 8
// Past this many subagents, one shared lane keeps the columns readable.
const MAX_AGENT_LANES = 2

type ToolCall = AgentJournalRenderItem & {
  body: Extract<AgentJournalRenderItem['body'], { kind: 'tool-call' }>
}

export type TurnSteps = {
  steps: ProcessFlowStep[]
  lanes: { column: ProcessFlowColumnId; label: string }[]
  running: boolean
}

function isToolCall(item: AgentJournalRenderItem): item is ToolCall {
  return item.body.kind === 'tool-call'
}

function field(input: unknown, key: string): string | null {
  if (!input || typeof input !== 'object') {
    return null
  }
  const value = (input as Record<string, unknown>)[key]
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/** What a call works on, in a few words: its file, command, pattern, query or URL. */
function callTarget(call: ToolCall): string {
  const { input } = call.body
  const path = toolFilePath(input)
  if (path) {
    return path.split(/[\\/]/).pop() ?? path
  }
  for (const key of ['command', 'pattern', 'query', 'url', 'description', 'prompt']) {
    const value = field(input, key)
    if (value) {
      return value.split('\n')[0]!.slice(0, 120)
    }
  }
  return typeof input === 'string' ? input.slice(0, 120) : ''
}

/** The calls of the chat's latest turn, in the order they were made. */
export function latestTurnCalls(items: readonly AgentJournalRenderItem[]): ToolCall[] {
  const calls = items.filter(isToolCall)
  const sorted = calls.toSorted(
    (a, b) => a.sequence - b.sequence || (a.sequenceIndex ?? 0) - (b.sequenceIndex ?? 0)
  )
  const last = sorted.at(-1)
  const turn = last?.turnScope?.kind === 'turn' ? last.turnScope.turnItemId : null
  if (!turn) {
    return sorted.slice(-SHOWN_CALLS)
  }
  return sorted.filter(
    (call) => call.turnScope?.kind === 'turn' && call.turnScope.turnItemId === turn
  )
}

/** Subagents in the order they first acted, named by the spawn calls in the order they were made. */
function subagentLanes(
  calls: readonly ToolCall[],
  input: ProcessFlowInput
): Map<string, { column: ProcessFlowColumnId; label: string }> {
  const spawns = calls.filter(
    (call) =>
      !call.agentId &&
      nativeChatToolCategory(call.body.name, call.body.mcpIdentity, call.body.input) ===
        'subAgentActivity'
  )
  const ids = [...new Set(calls.flatMap((call) => (call.agentId ? [call.agentId] : [])))]
  const shared = ids.length > MAX_AGENT_LANES
  return new Map(
    ids.map((id, index) => {
      const spawn = spawns[index]
      const name =
        (spawn &&
          (field(spawn.body.input, 'subagent_type') ?? field(spawn.body.input, 'description'))) ??
        input.t('components.native-chat.sessionPanel.flow.subagent', 'Subagent {{n}}', {
          n: index + 1
        })
      return [
        id,
        shared
          ? {
              column: 'agent:shared' as const,
              label: input.t('components.native-chat.sessionPanel.flow.subagents', 'Subagents')
            }
          : { column: `agent:${id}` as const, label: name }
      ]
    })
  )
}

/**
 * A chat's latest turn as steps: every tool call where it ran, subagents' calls in their own lanes,
 * web calls in the cloud. Running calls glow; failed ones say so.
 */
export function turnSteps(
  items: readonly AgentJournalRenderItem[],
  agentColumn: ProcessFlowColumnId,
  input: ProcessFlowInput
): TurnSteps {
  const { t } = input
  const calls = latestTurnCalls(items)
  const lanes = subagentLanes(calls, input)
  const shown = calls.slice(-SHOWN_CALLS)
  const steps: ProcessFlowStep[] = []
  if (calls.length > shown.length) {
    steps.push({
      id: 'earlier',
      column: agentColumn,
      title: t('components.native-chat.sessionPanel.flow.earlier', '+{{count}} earlier', {
        count: calls.length - shown.length
      }),
      detail: t('components.native-chat.sessionPanel.flow.earlierDetail', 'steps this turn'),
      state: 'done',
      tone: 'live',
      facts: []
    })
  }
  for (const call of shown) {
    const category = nativeChatToolCategory(call.body.name, call.body.mcpIdentity, call.body.input)
    const lane = call.agentId ? lanes.get(call.agentId) : undefined
    const column: ProcessFlowColumnId =
      category === 'webSearch' ? 'cloud' : (lane?.column ?? agentColumn)
    const text = toolStepText(call.body.name, JSON.stringify(call.body.input ?? ''))
    const target = call.body.name.startsWith('mcp__') ? text.detail : callTarget(call)
    const failed = call.body.state === 'failed'
    steps.push({
      id: call.itemId,
      column,
      title: text.title,
      detail: failed
        ? t('components.native-chat.sessionPanel.flow.failed', 'failed · {{target}}', { target })
        : target,
      state: call.body.state === 'running' ? 'now' : 'done',
      tone: failed ? 'attention' : 'live',
      hop:
        column === 'cloud' ? t('components.native-chat.sessionPanel.flow.web', 'Web') : undefined,
      facts: [
        [t('components.native-chat.sessionPanel.flow.tool', 'Tool'), call.body.name],
        ...(lane
          ? [[t('components.native-chat.sessionPanel.flow.agent', 'Agent'), lane.label] as const]
          : []),
        ...(target
          ? [[t('components.native-chat.sessionPanel.flow.input', 'Input'), target] as const]
          : []),
        ...(call.body.durationMs
          ? [
              [
                t('components.native-chat.sessionPanel.flow.took', 'Took'),
                `${(call.body.durationMs / 1000).toFixed(1)} s`
              ] as const
            ]
          : [])
      ]
    })
  }
  const laneList = [...new Map([...lanes.values()].map((lane) => [lane.column, lane])).values()]
  return { steps, lanes: laneList, running: shown.some((call) => call.body.state === 'running') }
}
