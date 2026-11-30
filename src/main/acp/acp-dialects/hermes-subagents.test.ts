import { describe, expect, it } from 'vitest'
import type { AgentJournalToolCallItem } from '../../../shared/agent-session/journal/agent-session-journal-types'
import type { ToolCallUpdate } from '../generated/acp-protocol.generated'
import { hermesToolSubagents } from './hermes-subagents'

// Text shapes are hermes-agent acp_adapter/tools.py's `_start_delegate` and `_format_delegate_result`.
const tool = {
  kind: 'tool-call',
  name: 'delegate_task',
  input: {},
  state: 'running'
} as AgentJournalToolCallItem

function update(status: ToolCallUpdate['status'], text: string): ToolCallUpdate {
  return {
    toolCallId: 'tc1',
    status,
    content: [{ type: 'content', content: { type: 'text', text } }]
  } as ToolCallUpdate
}

describe('hermesToolSubagents', () => {
  it('reads each delegated goal and its ending from the call text', () => {
    expect(
      hermesToolSubagents(
        update(
          'in_progress',
          'Delegating 2 tasks\n\n1. Summarize the queue (researcher)\n2. Check the digest (has parens)'
        ),
        tool
      )
    ).toEqual([
      { id: 'tc1:1', state: 'working', label: 'Summarize the queue', agentType: 'researcher' },
      { id: 'tc1:2', state: 'working', label: 'Check the digest (has parens)' }
    ])
    expect(
      hermesToolSubagents(
        update(
          'completed',
          'Delegation results: 2 tasks in 14s\n\n✅ Task 1: completed (current, role=researcher, 9s)\nThree new videos.\nTools: read_file, web_search\n\n✗ Task 2: timeout (current, 14s)\nError: ran out of time'
        ),
        tool
      )
    ).toEqual([
      {
        id: 'tc1:1',
        state: 'completed',
        reply: 'Three new videos.\nTools: read_file, web_search'
      },
      { id: 'tc1:2', state: 'failed', error: 'Error: ran out of time' }
    ])
  })
})
