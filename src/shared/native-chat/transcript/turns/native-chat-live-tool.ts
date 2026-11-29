import type { AgentJournalRenderItem } from '../../../agent-session/journal/agent-session-journal-types'
import { isRootAgentJournalItem } from '../../../agent-session/journal/agent-session-journal-producer'
import { readAgentJournalTurn } from '../../../agent-session/lifecycle/records/agent-session-turn-record'
import {
  describeActiveToolCall,
  type NativeChatActiveToolDescriptor
} from '../../tools/native-chat-tool-activity'

export type NativeChatLiveTool = {
  /** The newest call still running. */
  latest: NativeChatActiveToolDescriptor
  /** Calls running at once, the newest included. */
  running: number
}

/** How far back to look: running calls sit at the end of a live turn. */
const SCAN_LIMIT = 400

/**
 * The root agent's tool calls running right now, for the live tail line. Stops at the running
 * turn's start, so a call orphaned by an earlier turn can never read as current.
 */
export function selectNativeChatLiveTool(
  items: readonly AgentJournalRenderItem[] | undefined
): NativeChatLiveTool | null {
  if (!items) {
    return null
  }
  let latest: NativeChatActiveToolDescriptor | null = null
  let running = 0
  const stop = Math.max(0, items.length - SCAN_LIMIT)
  for (let index = items.length - 1; index >= stop; index -= 1) {
    const item = items[index]
    if (!item) {
      continue
    }
    if (readAgentJournalTurn(item.body)?.state === 'running') {
      break
    }
    const body = item.body
    if (body.kind !== 'tool-call' || body.state !== 'running' || !isRootAgentJournalItem(item)) {
      continue
    }
    running += 1
    latest ??= describeActiveToolCall({
      type: 'tool-call',
      name: body.name,
      input: body.input,
      state: body.state
    })
  }
  return latest ? { latest, running } : null
}
