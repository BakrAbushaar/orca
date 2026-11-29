/** One Hermes session as read from a profile's state.db. */
export type LocalTeamSessionRow = {
  profile: string
  id: string
  /** Hermes' session source; `oneshot` sessions were handed over by another agent (Claude, Orca). */
  source: string
  model: string | null
  /** Unix seconds. */
  startedAt: number
  endedAt: number | null
  inputTokens: number
  outputTokens: number
  toolCalls: number
  title: string | null
  /** Characters in the first user message and the last assistant message: what crossed back to the caller. */
  briefChars: number
  answerChars: number
}

export type LocalTeamTotals = {
  sessions: number
  inputTokens: number
  outputTokens: number
  toolCalls: number
  /** Only sessions that ended; chats left open for days would inflate it. */
  runtimeSeconds: number
}

export type LocalTeamUsageSummary = {
  generatedAt: number
  all: LocalTeamTotals
  delegated: LocalTeamTotals & {
    /** Brief plus answer characters at four per token. */
    returnedTokens: number
    /** Delegated input plus output tokens minus returned tokens, never below zero. */
    tokensSaved: number
  }
  byProfile: (LocalTeamTotals & { profile: string })[]
  /** Local calendar days, oldest first; only days with sessions. */
  byDay: (LocalTeamTotals & { day: string })[]
  /** Newest first. */
  recent: LocalTeamSessionRow[]
}

export type LocalTeamUsageResult =
  | { status: 'ok'; summary: LocalTeamUsageSummary; databases: number; failures: string[] }
  | { status: 'not-found'; hermesHome: string }
