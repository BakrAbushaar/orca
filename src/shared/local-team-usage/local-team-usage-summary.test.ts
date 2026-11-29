import { expect, it } from 'vitest'
import { summarizeLocalTeamUsage } from './local-team-usage-summary'
import type { LocalTeamSessionRow } from './local-team-usage-types'

function row(fields: Partial<LocalTeamSessionRow>): LocalTeamSessionRow {
  return {
    profile: 'general',
    id: 'unset',
    source: 'cli',
    model: null,
    startedAt: 0,
    endedAt: null,
    inputTokens: 0,
    outputTokens: 0,
    toolCalls: 0,
    title: null,
    briefChars: 0,
    answerChars: 0,
    ...fields
  }
}

it('totals, savings, grouping and recency follow the session rows', () => {
  const rows = [
    row({
      profile: 'deep',
      id: 'deep-a',
      source: 'oneshot',
      model: 'qwen3.6-35b',
      startedAt: 100,
      endedAt: 400,
      inputTokens: 900,
      outputTokens: 300,
      toolCalls: 7,
      title: 'audit the parser',
      briefChars: 800,
      answerChars: 400
    }),
    row({
      profile: 'deep',
      id: 'deep-b',
      source: 'oneshot',
      model: 'qwen3.6-35b',
      startedAt: 1500,
      endedAt: 2200,
      inputTokens: 600,
      outputTokens: 200,
      toolCalls: 3,
      title: 'fix the flaky test',
      briefChars: 200,
      answerChars: 100
    }),
    row({
      profile: 'general',
      id: 'general-a',
      source: 'oneshot',
      model: null,
      startedAt: 1800,
      endedAt: 1750,
      inputTokens: 300,
      outputTokens: 100,
      toolCalls: 2,
      title: null,
      briefChars: 90,
      answerChars: 60
    }),
    row({
      profile: 'general',
      id: 'general-open',
      source: 'cli',
      model: 'qwen3.6-35b',
      startedAt: 2500,
      endedAt: null,
      inputTokens: 1000,
      outputTokens: 400,
      toolCalls: 5,
      title: 'dashboard review',
      briefChars: 400,
      answerChars: 400
    })
  ]

  const summary = summarizeLocalTeamUsage(rows, {
    now: 5000,
    dayKey: (seconds) => (seconds < 1000 ? 'day-a' : 'day-b'),
    recentLimit: 2
  })

  expect(summary).toEqual({
    generatedAt: 5000,
    all: {
      sessions: 4,
      inputTokens: 2800,
      outputTokens: 1000,
      toolCalls: 17,
      runtimeSeconds: 1000
    },
    delegated: {
      sessions: 3,
      inputTokens: 1800,
      outputTokens: 600,
      toolCalls: 12,
      runtimeSeconds: 1000,
      returnedTokens: 413,
      tokensSaved: 1987
    },
    byProfile: [
      {
        profile: 'deep',
        sessions: 2,
        inputTokens: 1500,
        outputTokens: 500,
        toolCalls: 10,
        runtimeSeconds: 1000
      },
      {
        profile: 'general',
        sessions: 2,
        inputTokens: 1300,
        outputTokens: 500,
        toolCalls: 7,
        runtimeSeconds: 0
      }
    ],
    byDay: [
      {
        day: 'day-a',
        sessions: 1,
        inputTokens: 900,
        outputTokens: 300,
        toolCalls: 7,
        runtimeSeconds: 300
      },
      {
        day: 'day-b',
        sessions: 3,
        inputTokens: 1900,
        outputTokens: 700,
        toolCalls: 10,
        runtimeSeconds: 700
      }
    ],
    recent: [
      {
        profile: 'general',
        id: 'general-open',
        source: 'cli',
        model: 'qwen3.6-35b',
        startedAt: 2500,
        endedAt: null,
        inputTokens: 1000,
        outputTokens: 400,
        toolCalls: 5,
        title: 'dashboard review',
        briefChars: 400,
        answerChars: 400
      },
      {
        profile: 'general',
        id: 'general-a',
        source: 'oneshot',
        model: null,
        startedAt: 1800,
        endedAt: 1750,
        inputTokens: 300,
        outputTokens: 100,
        toolCalls: 2,
        title: null,
        briefChars: 90,
        answerChars: 60
      }
    ]
  })
})
