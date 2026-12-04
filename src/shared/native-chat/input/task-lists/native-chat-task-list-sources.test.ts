import { describe, expect, it } from 'vitest'
import type { NativeChatBlock, NativeChatMessage } from '../../native-chat-types'
import { foldTaskToolCalls, hermesTodoWrites } from './native-chat-task-list-sources'
import { nativeChatDockedTaskList } from './native-chat-task-list-state'

const plan = [
  { id: '1', content: 'Read the config', status: 'in_progress' },
  { id: '2', content: 'Fix the bug', status: 'pending' },
  { id: '3', content: 'Run the tests', status: 'pending' }
]

let nextId = 0
function hermesTurn(name: string, input: unknown): NativeChatMessage {
  const callId = `call-${++nextId}`
  const blocks: NativeChatBlock[] = [
    { type: 'tool-call', name, input, callId, state: 'completed' },
    { type: 'tool-result', output: '{"todos": []}', callId }
  ]
  return { id: callId, role: 'assistant', blocks, timestamp: null } as unknown as NativeChatMessage
}

describe("Hermes' todo tool as a checklist", () => {
  it('reads a direct call and both shapes of the tool_call bridge', () => {
    expect(hermesTodoWrites('todo_list', { todos: plan })).toEqual([{ todos: plan, merge: false }])
    expect(hermesTodoWrites('todo', JSON.stringify({ todos: plan, merge: true }))).toEqual([
      { todos: plan, merge: true }
    ])
    // The bridge's arguments may arrive as a JSON string.
    expect(
      hermesTodoWrites('tool_call', {
        calls: [{ name: 'todo_list', arguments: JSON.stringify({ todos: plan }) }]
      })
    ).toEqual([{ todos: plan, merge: false }])
    expect(
      hermesTodoWrites('tool_call', { name: 'todo_list', arguments: { todos: plan } })
    ).toEqual([{ todos: plan, merge: false }])
  })

  it('ignores other tools, other bridged calls and reads of the list', () => {
    expect(hermesTodoWrites('terminal', { todos: plan })).toEqual([])
    expect(
      hermesTodoWrites('tool_call', { calls: [{ name: 'web_search', arguments: { q: 'x' } }] })
    ).toEqual([])
    expect(hermesTodoWrites('todo_list', {})).toEqual([])
    expect(hermesTodoWrites('tool_call', 'not json')).toEqual([])
  })

  it('folds a plan, merged status updates, a cancelled item and an added one', () => {
    const list = foldTaskToolCalls([
      { name: 'todo_list', input: { todos: plan } },
      {
        name: 'tool_call',
        input: {
          calls: [
            {
              name: 'todo_list',
              arguments: {
                merge: true,
                todos: [
                  { id: '1', status: 'completed' },
                  { id: 2, status: 'in_progress' },
                  { id: '3', content: 'Run the tests', status: 'cancelled' },
                  { id: '4', content: 'Run the fixed tests', status: 'pending' }
                ]
              }
            }
          ]
        }
      }
    ])
    expect(list?.tasks).toEqual([
      { content: 'Read the config', status: 'completed' },
      { content: 'Fix the bug', status: 'in_progress' },
      { content: 'Run the fixed tests', status: 'pending' }
    ])
  })

  it('docks the latest Hermes plan above the composer, a fresh plan replacing the old one', () => {
    const first = hermesTurn('todo_list', { todos: plan })
    const progress = hermesTurn('tool_call', {
      calls: [
        { name: 'todo_list', arguments: { merge: true, todos: [{ id: '1', status: 'completed' }] } }
      ]
    })
    expect(nativeChatDockedTaskList([first, progress])?.tasks.map((task) => task.status)).toEqual([
      'completed',
      'pending',
      'pending'
    ])
    const fresh = hermesTurn('todo_list', {
      todos: [{ id: 'a', content: 'Start over', status: 'in_progress' }]
    })
    expect(nativeChatDockedTaskList([first, progress, fresh])?.tasks).toEqual([
      { content: 'Start over', status: 'in_progress' }
    ])
  })
})
