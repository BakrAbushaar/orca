import { readLocalTeamSessions } from '../foreign-sqlite-readers/foreign-sqlite-reader-spawn'
import { summarizeLocalTeamUsage } from '../../shared/local-team-usage/local-team-usage-summary'
import type { LocalTeamUsageResult } from '../../shared/local-team-usage/local-team-usage-types'

/** Every Hermes profile's sessions on this computer, summarized for the Stats pane. */
export async function readLocalTeamUsage(
  hermesHome: string | null = null
): Promise<LocalTeamUsageResult> {
  // The worker finds the stores and reads them; only the arithmetic happens here.
  const read = await readLocalTeamSessions(hermesHome)
  if (read.status === 'not-found') {
    return read
  }
  if (read.status === 'error') {
    return {
      status: 'ok',
      summary: summarizeLocalTeamUsage([], { now: Date.now() / 1000 }),
      databases: 0,
      failures: [read.error]
    }
  }
  return {
    status: 'ok',
    summary: summarizeLocalTeamUsage(read.rows, { now: Date.now() / 1000 }),
    databases: read.databases,
    failures: read.failures
  }
}
