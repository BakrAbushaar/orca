import { describe, expect, it } from 'vitest'
import type { AgentChildRowModel } from '../agent-child-row-model'
import { buildBackgroundTasksSheet } from './background-tasks-sheet'

function row(id: string, over: Partial<AgentChildRowModel> = {}): AgentChildRowModel {
  return {
    id,
    kind: 'command',
    displayState: 'working',
    name: id,
    detail: null,
    firstObservedAt: 1,
    recencyAt: 1,
    canStop: true,
    settled: false,
    owned: [],
    ...over
  } as AgentChildRowModel
}

describe('background tasks sheet', () => {
  it('splits running from finished, newest finished first', () => {
    const sheet = buildBackgroundTasksSheet([
      {
        kind: 'command',
        tasks: [
          { row: row('live'), state: 'working' },
          { row: row('old', { settled: true, settledAt: 10 }), state: 'done' },
          { row: row('new', { settled: true, settledAt: 20 }), state: 'done' }
        ]
      }
    ])
    expect(sheet.running.map((entry) => entry.row.id)).toEqual(['live'])
    expect(sheet.finished.map((entry) => entry.row.id)).toEqual(['new', 'old'])
  })

  it("lists a workflow's agents, nested ones too, and sums their tokens", () => {
    const flow = row('flow', {
      kind: 'workflow',
      owned: [
        row('a', { kind: 'agent', totalTokens: 100 }),
        row('shell', { owned: [row('b', { kind: 'agent', totalTokens: 50 })] }),
        row('c', { kind: 'agent' })
      ]
    })
    const [entry] = buildBackgroundTasksSheet([
      { kind: 'workflow', tasks: [{ row: flow, state: 'working' }] }
    ]).running
    expect(entry.agents.map((agent) => agent.id)).toEqual(['a', 'b', 'c'])
    expect(entry.tokens).toBe(150)
    expect(
      buildBackgroundTasksSheet([
        { kind: 'workflow', tasks: [{ row: { ...flow, totalTokens: 9 }, state: 'working' }] }
      ]).running[0].tokens
    ).toBe(9)
  })
})
