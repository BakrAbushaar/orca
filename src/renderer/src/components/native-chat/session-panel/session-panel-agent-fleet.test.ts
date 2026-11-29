import { describe, expect, it } from 'vitest'
import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import { summarizeAgentFleet } from './session-panel-agent-fleet'

const NOW = 10_000_000

function entry(paneKey: string, overrides: Partial<AgentStatusEntry>): AgentStatusEntry {
  return {
    state: 'working',
    prompt: '',
    updatedAt: NOW,
    stateStartedAt: NOW - 1_000,
    paneKey,
    stateHistory: [],
    ...overrides
  }
}

describe('summarizeAgentFleet', () => {
  it('counts working, waiting-on-you and done agents', () => {
    const fleet = summarizeAgentFleet(
      [
        entry('a', { state: 'working' }),
        entry('b', { state: 'working', workingMode: 'monitoring' }),
        entry('c', { state: 'waiting' }),
        entry('d', { state: 'blocked' }),
        entry('e', { state: 'done' })
      ],
      NOW
    )
    expect(fleet).toMatchObject({ working: 2, needsYou: 2, done: 1 })
  })

  it('lists agents that need you first, then the longest-running', () => {
    const fleet = summarizeAgentFleet(
      [
        entry('recent', { state: 'working', stateStartedAt: NOW - 1_000 }),
        entry('older', { state: 'working', stateStartedAt: NOW - 60_000 }),
        entry('asks', { state: 'waiting', stateStartedAt: NOW - 500 })
      ],
      NOW
    )
    expect(fleet.busy.map((row) => row.paneKey)).toEqual(['asks', 'older', 'recent'])
  })

  it('leaves out slept panes and statuses that went silent', () => {
    const fleet = summarizeAgentFleet(
      [
        entry('asleep', { state: 'working', paneSleep: { ptyId: 'p' } }),
        // Silent for an hour: past the 30-minute freshness window, so idle.
        entry('silent', { state: 'working', updatedAt: NOW - 3_600_000 })
      ],
      NOW
    )
    expect(fleet).toEqual({ working: 0, needsYou: 0, done: 0, busy: [] })
  })
})
