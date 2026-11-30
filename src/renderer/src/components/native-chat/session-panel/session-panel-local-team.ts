import type {
  LocalTeamSessionRow,
  LocalTeamUsageSummary
} from '../../../../../shared/local-team-usage/local-team-usage-types'

/** The local calendar day, in the `YYYY-MM-DD` form the local team summary groups by. */
export function todayKey(now: number): string {
  const date = new Date(now)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export type LocalTeamToday = {
  sessions: number
  tokens: number
  /** The newest session started today, if any. */
  latest: LocalTeamSessionRow | null
}

// ask_bot's longest timeout; an unended run older than this crashed rather than still working.
const RUN_LIMIT_SECONDS = 2 * 60 * 60

/** Bot runs another agent handed over that have not ended yet, oldest first. */
export function localTeamRunning(
  summary: LocalTeamUsageSummary,
  now: number
): LocalTeamSessionRow[] {
  const nowSeconds = now / 1000
  return summary.recent
    .filter(
      (row) =>
        row.source === 'oneshot' &&
        row.endedAt === null &&
        nowSeconds - row.startedAt < RUN_LIMIT_SECONDS
    )
    .sort((left, right) => left.startedAt - right.startedAt)
}

export function localTeamToday(summary: LocalTeamUsageSummary, day: string): LocalTeamToday {
  const totals = summary.byDay.find((entry) => entry.day === day)
  const latest = summary.recent[0]
  return {
    sessions: totals?.sessions ?? 0,
    tokens: totals ? totals.inputTokens + totals.outputTokens : 0,
    latest: latest && todayKey(latest.startedAt * 1000) === day ? latest : null
  }
}
