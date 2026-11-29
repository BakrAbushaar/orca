import { defineFixture } from '../../component-fixtures/component-fixture'
import { summarizeLocalTeamUsage } from '../../../../shared/local-team-usage/local-team-usage-summary'
import type { LocalTeamSessionRow } from '../../../../shared/local-team-usage/local-team-usage-types'
import { LocalTeamUsageView } from './LocalTeamUsagePane'

const DAY = 86_400
const START = Date.UTC(2026, 10, 20) / 1000

function session(index: number): LocalTeamSessionRow {
  const profile = ['deep', 'general', 'general', 'cyber', 'deep', 'jobs'][index % 6] ?? 'general'
  const handedOver = index % 4 !== 3
  const startedAt = START + Math.floor(index / 3) * DAY + (index % 3) * 3_600
  const inputTokens = 40_000 + ((index * 97_000) % 900_000)
  return {
    profile,
    id: `sample-${index}`,
    source: handedOver ? 'oneshot' : 'cli',
    model: 'current',
    startedAt,
    endedAt: startedAt + 120 + ((index * 53) % 600),
    inputTokens,
    outputTokens: Math.round(inputTokens / 40),
    toolCalls: 3 + (index % 9) * 4,
    title: null,
    briefChars: 1_800,
    answerChars: 4_200
  }
}

const rows = Array.from({ length: 26 }, (_, index) => session(index))

export const sample = defineFixture({
  width: 900,
  render: () => (
    <LocalTeamUsageView
      result={{
        status: 'ok',
        summary: summarizeLocalTeamUsage(rows, { now: START + 9 * DAY, recentLimit: 8 }),
        databases: 4,
        failures: []
      }}
      refreshing={false}
      onRefresh={() => {}}
    />
  )
})

export const notFound = defineFixture({
  width: 900,
  render: () => (
    <LocalTeamUsageView
      result={{ status: 'not-found', hermesHome: '/Users/me/.hermes' }}
      refreshing={false}
      onRefresh={() => {}}
    />
  )
})
