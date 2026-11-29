import type {
  LocalTeamSessionRow,
  LocalTeamTotals,
  LocalTeamUsageSummary
} from './local-team-usage-types'

const DEFAULT_RECENT_LIMIT = 15

export function summarizeLocalTeamUsage(
  rows: readonly LocalTeamSessionRow[],
  options: { now: number; dayKey?: (unixSeconds: number) => string; recentLimit?: number }
): LocalTeamUsageSummary {
  const dayOf = options.dayKey ?? localDay
  const all = emptyTotals()
  const delegated = emptyTotals()
  const profiles = new Map<string, LocalTeamTotals>()
  const days = new Map<string, LocalTeamTotals>()
  let rawReturnedTokens = 0

  for (const row of rows) {
    addRow(all, row)
    addRow(totalsFor(profiles, row.profile), row)
    addRow(totalsFor(days, dayOf(row.startedAt)), row)
    if (row.source === 'oneshot') {
      addRow(delegated, row)
      rawReturnedTokens += (row.briefChars + row.answerChars) / 4
    }
  }

  const returnedTokens = Math.round(rawReturnedTokens)
  return {
    generatedAt: options.now,
    all,
    delegated: {
      ...delegated,
      returnedTokens,
      tokensSaved: Math.max(0, delegated.inputTokens + delegated.outputTokens - returnedTokens)
    },
    byProfile: [...profiles.entries()]
      .map(([profile, totals]) => ({ profile, ...totals }))
      .sort(byInputThenName),
    byDay: [...days.entries()]
      .map(([day, totals]) => ({ day, ...totals }))
      .sort((left, right) => (left.day < right.day ? -1 : 1)),
    recent: rows
      .slice()
      .sort((left, right) => right.startedAt - left.startedAt)
      .slice(0, options.recentLimit ?? DEFAULT_RECENT_LIMIT)
  }
}

function runtimeOf(row: LocalTeamSessionRow): number {
  return row.endedAt !== null && row.endedAt >= row.startedAt ? row.endedAt - row.startedAt : 0
}

function emptyTotals(): LocalTeamTotals {
  return { sessions: 0, inputTokens: 0, outputTokens: 0, toolCalls: 0, runtimeSeconds: 0 }
}

function addRow(totals: LocalTeamTotals, row: LocalTeamSessionRow): void {
  totals.sessions += 1
  totals.inputTokens += row.inputTokens
  totals.outputTokens += row.outputTokens
  totals.toolCalls += row.toolCalls
  totals.runtimeSeconds += runtimeOf(row)
}

function totalsFor(groups: Map<string, LocalTeamTotals>, key: string): LocalTeamTotals {
  const existing = groups.get(key)
  if (existing !== undefined) {
    return existing
  }
  const created = emptyTotals()
  groups.set(key, created)
  return created
}

function localDay(unixSeconds: number): string {
  const date = new Date(unixSeconds * 1000)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function byInputThenName(
  left: LocalTeamTotals & { profile: string },
  right: LocalTeamTotals & { profile: string }
): number {
  if (left.inputTokens !== right.inputTokens) {
    return right.inputTokens - left.inputTokens
  }
  return left.profile < right.profile ? -1 : 1
}
