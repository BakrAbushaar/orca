// Hermes reports delegate_task children only in the call's own text: the start lists each goal,
// the result each task's status, model, time and summary (hermes-agent acp_adapter/tools.py).

import type { AgentJournalToolCallItem } from '../../../shared/agent-session/journal/agent-session-journal-types'
import type { NativeChatSubagentState } from '../../../shared/native-chat/native-chat-types'
import type { ToolCallContent, ToolCallUpdate } from '../generated/acp-protocol.generated'
import type { AcpSubagentUpdate } from './acp-dialect'

const START_MANY = /^Delegating (\d+) tasks\n/u
const START_LINE = /^(\d+)\. (.+?)(?: \(([\w-]+)\))?$/u
const START_ONE = /^Delegating task(?::\n([\s\S]+))?$/u
const RESULTS = /^Delegation results: /u
const RESULT_HEAD = /^\S+ Task (\d+|\?): (\w+)(?: \((.*)\))?$/u
// Hermes lists at most this many goals; a failed call can end any of them.
const MAX_LISTED = 8

function text(update: ToolCallUpdate): string | undefined {
  return update.content
    ?.map((block: ToolCallContent) =>
      block.type === 'content' && block.content.type === 'text' ? block.content.text : undefined
    )
    .find(Boolean)
    ?.trim()
}

function childId(callId: string, index: number): string {
  return `${callId}:${index}`
}

function resultState(status: string): NativeChatSubagentState {
  return status === 'completed' ? 'completed' : status === 'interrupted' ? 'stopped' : 'failed'
}

function started(callId: string, body: string): AcpSubagentUpdate[] {
  if (START_MANY.test(body)) {
    return body.split('\n').flatMap((line): AcpSubagentUpdate[] => {
      const match = START_LINE.exec(line.trim())
      return match
        ? [
            {
              id: childId(callId, Number(match[1])),
              state: 'working',
              label: match[2]!.trim(),
              ...(match[3] ? { agentType: match[3] } : {})
            }
          ]
        : []
    })
  }
  const one = START_ONE.exec(body)
  return one
    ? [{ id: childId(callId, 1), state: 'working', label: one[1]?.trim() || 'Delegated task' }]
    : []
}

function settled(callId: string, body: string): AcpSubagentUpdate[] {
  const updates: AcpSubagentUpdate[] = []
  let current: { update: AcpSubagentUpdate; lines: string[] } | null = null
  const flush = (): void => {
    if (!current) {
      return
    }
    const message = current.lines.join('\n').trim()
    if (message) {
      if (current.update.state === 'completed') {
        current.update.reply = message
      } else {
        current.update.error = message
      }
    }
    updates.push(current.update)
    current = null
  }
  for (const line of body.split('\n').slice(1)) {
    const head = RESULT_HEAD.exec(line.trim())
    if (head) {
      flush()
      const index = Number(head[1])
      if (Number.isInteger(index)) {
        current = {
          update: { id: childId(callId, index), state: resultState(head[2]!) },
          lines: []
        }
      }
      continue
    }
    current?.lines.push(line)
  }
  flush()
  return updates
}

function endAll(
  callId: string,
  state: NativeChatSubagentState,
  error?: string
): AcpSubagentUpdate[] {
  return Array.from({ length: MAX_LISTED }, (_, at) => ({
    id: childId(callId, at + 1),
    state,
    knownOnly: true as const,
    ...(error ? { error } : {})
  }))
}

export function hermesToolSubagents(
  update: ToolCallUpdate,
  tool: AgentJournalToolCallItem
): AcpSubagentUpdate[] {
  if (tool.name !== 'delegate_task') {
    return []
  }
  const callId = update.toolCallId
  const body = text(update)
  if (update.status === 'completed' || update.status === 'failed') {
    if (body && RESULTS.test(body)) {
      return settled(callId, body)
    }
    if (update.status === 'failed') {
      return endAll(callId, 'failed', body)
    }
    // A completed call without results was backgrounded; its children report nothing more here.
    return []
  }
  return body ? started(callId, body) : []
}
