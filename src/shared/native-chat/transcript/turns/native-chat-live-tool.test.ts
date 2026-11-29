import { describe, expect, it } from 'vitest'
import type {
  AgentJournalItemBody,
  AgentJournalRenderItem,
  AgentJournalToolCallState
} from '../../../agent-session/journal/agent-session-journal-types'
import { selectNativeChatLiveTool } from './native-chat-live-tool'

let sequence = 0
function item(body: AgentJournalItemBody, agentId?: string): AgentJournalRenderItem {
  sequence += 1
  return {
    itemId: `i${sequence}`,
    revision: 1,
    body,
    sequence,
    observedAt: sequence,
    ...(agentId ? { agentId } : {})
  }
}
const tool = (name: string, input: unknown, state: AgentJournalToolCallState = 'running') =>
  item({ kind: 'tool-call', name, input, state })
const turnStart = () => item({ kind: 'turn', turnId: 't1', state: 'running' })

describe('selectNativeChatLiveTool', () => {
  it('names the newest running call and counts the others running with it', () => {
    const live = selectNativeChatLiveTool([
      turnStart(),
      tool('Read', { file_path: 'src/a.ts' }, 'completed'),
      tool('Bash', { command: 'pnpm test' }),
      tool('Grep', { pattern: 'TODO' })
    ])
    expect(live?.running).toBe(2)
    expect(live?.latest).toMatchObject({ toolName: 'Grep', isCommand: false })
  })

  it('describes a shell command by its command', () => {
    const live = selectNativeChatLiveTool([turnStart(), tool('Bash', { command: 'pnpm test' })])
    expect(live?.latest).toMatchObject({ key: 'runningPreview', isCommand: true })
    expect(live?.latest.preview).toContain('pnpm test')
  })

  it('ignores subagent calls, finished calls and calls before the running turn', () => {
    expect(
      selectNativeChatLiveTool([
        tool('Bash', { command: 'old orphan' }),
        turnStart(),
        tool('Read', { file_path: 'a.ts' }, 'completed'),
        item(
          { kind: 'tool-call', name: 'Bash', input: { command: 'x' }, state: 'running' },
          'sub-1'
        )
      ])
    ).toBeNull()
    expect(selectNativeChatLiveTool(undefined)).toBeNull()
  })
})
