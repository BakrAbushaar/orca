import { describe, expect, it } from 'vitest'
import type { LocalTeamUsageSummary } from '../../../../../shared/local-team-usage/local-team-usage-types'
import { localTeamToday, todayKey } from './session-panel-local-team'

const totals = { sessions: 0, inputTokens: 0, outputTokens: 0, toolCalls: 0, runtimeSeconds: 0 }

function summary(overrides: Partial<LocalTeamUsageSummary>): LocalTeamUsageSummary {
  return {
    generatedAt: 0,
    all: totals,
    delegated: { ...totals, returnedTokens: 0, tokensSaved: 0 },
    byProfile: [],
    byDay: [],
    recent: [],
    ...overrides
  }
}

describe('localTeamToday', () => {
  const noon = new Date(2026, 10, 29, 12, 0, 0).getTime()
  const day = todayKey(noon)

  it('keys days by local date', () => {
    expect(day).toBe('2026-11-29')
  })

  it("sums today's tokens and keeps only a session started today", () => {
    const row = {
      profile: 'deep',
      id: 'a',
      source: 'oneshot',
      model: null,
      startedAt: noon / 1000 - 60,
      endedAt: null,
      inputTokens: 10,
      outputTokens: 5,
      toolCalls: 1,
      title: 'Read the updater',
      briefChars: 0,
      answerChars: 0
    }
    const today = localTeamToday(
      summary({
        byDay: [
          { day: '2026-11-28', ...totals, sessions: 9, inputTokens: 999 },
          { day, ...totals, sessions: 2, inputTokens: 1_000, outputTokens: 200 }
        ],
        recent: [row]
      }),
      day
    )
    expect(today).toEqual({ sessions: 2, tokens: 1_200, latest: row })
  })

  it('is empty on a day without sessions', () => {
    const yesterday = { ...totals, sessions: 1 }
    const today = localTeamToday(summary({ byDay: [{ day: '2026-11-28', ...yesterday }] }), day)
    expect(today).toEqual({ sessions: 0, tokens: 0, latest: null })
  })
})
