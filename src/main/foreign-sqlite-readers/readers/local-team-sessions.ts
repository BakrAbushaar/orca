import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import SyncDatabase from '../../sqlite/sync-database'
import { getHermesHome } from '../../hermes/hermes-default-home'
import {
  HERMES_PROFILE_NAME,
  hermesProfileRoot
} from '../../../shared/agent-launch/startup/hermes-profile'
import type { LocalTeamSessionRow } from '../../../shared/local-team-usage/local-team-usage-types'
import type { LocalTeamSessionsReadResult, LocalTeamStoreRead } from '../local-team-sessions-result'

const OPEN_TIMEOUT_MS = 1_000

// Brief and answer: the first user message and the last assistant one, what crossed back to the caller.
function sessionsSql(hasMessages: boolean): string {
  const briefAndAnswer = hasMessages
    ? `COALESCE((SELECT length(m.content) FROM messages m
    WHERE m.session_id = s.id AND m.role = 'user' ORDER BY m.id ASC LIMIT 1), 0) AS brief_chars,
  COALESCE((SELECT length(m.content) FROM messages m
    WHERE m.session_id = s.id AND m.role = 'assistant' ORDER BY m.id DESC LIMIT 1), 0) AS answer_chars`
    : '0 AS brief_chars, 0 AS answer_chars'
  return `
SELECT s.id, s.source, s.model, s.started_at, s.ended_at,
  COALESCE(s.input_tokens, 0) AS input_tokens,
  COALESCE(s.output_tokens, 0) AS output_tokens,
  COALESCE(s.tool_call_count, 0) AS tool_calls,
  s.title,
  ${briefAndAnswer}
FROM sessions s`
}

const nullableText = lazyZodSchema(() => z.string().nullable().catch(null))
const count = lazyZodSchema(() => z.coerce.number().catch(0))
const rowsSchema = lazyZodSchema(() =>
  z.array(
    z.object({
      id: z.coerce.string(),
      source: z.string().catch('unknown'),
      model: nullableText,
      started_at: z.coerce.number(),
      ended_at: z.coerce.number().nullable().catch(null),
      input_tokens: count,
      output_tokens: count,
      tool_calls: count,
      title: nullableText,
      brief_chars: count,
      answer_chars: count
    })
  )
)

/** Open only in a worker: a busy Hermes store can hold its WAL lock for seconds. */
export function readLocalTeamSessions(dbPath: string, profile: string): LocalTeamStoreRead {
  if (!existsSync(dbPath)) {
    return { status: 'missing' }
  }
  let db: SyncDatabase | null = null
  try {
    db = new SyncDatabase(dbPath, { readonly: true, fileMustExist: true, timeout: OPEN_TIMEOUT_MS })
    db.pragma('query_only = ON')
    const hasMessages =
      db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'messages'").get() !==
      undefined
    const rows = rowsSchema.parse(db.prepare(sessionsSql(hasMessages)).all())
    return {
      status: 'ok',
      rows: rows.map((row) => ({
        profile,
        id: row.id,
        source: row.source,
        model: row.model,
        startedAt: row.started_at,
        endedAt: row.ended_at,
        inputTokens: row.input_tokens,
        outputTokens: row.output_tokens,
        toolCalls: row.tool_calls,
        title: row.title,
        briefChars: row.brief_chars,
        answerChars: row.answer_chars
      }))
    }
  } catch (error) {
    return { status: 'error', error: error instanceof Error ? error.message : String(error) }
  } finally {
    db?.close()
  }
}

function profileStores(root: string): { profile: string; dbPath: string }[] {
  const stores = [{ profile: 'default', dbPath: join(root, 'state.db') }]
  try {
    for (const entry of readdirSync(join(root, 'profiles'), { withFileTypes: true })) {
      if (
        (entry.isDirectory() || entry.isSymbolicLink()) &&
        entry.name !== 'default' &&
        HERMES_PROFILE_NAME.test(entry.name)
      ) {
        stores.push({ profile: entry.name, dbPath: join(root, 'profiles', entry.name, 'state.db') })
      }
    }
  } catch {
    // No profiles folder: the root store is the only one.
  }
  return stores.sort((a, b) => a.profile.localeCompare(b.profile))
}

/** Every Hermes profile's sessions; HERMES_HOME may name a profile, whose root is the install. */
export function readLocalTeamStores(hermesHome: string | null): LocalTeamSessionsReadResult {
  const root = hermesProfileRoot(hermesHome ?? getHermesHome())
  const rows: LocalTeamSessionRow[] = []
  const failures: string[] = []
  let databases = 0
  for (const store of profileStores(root)) {
    const read = readLocalTeamSessions(store.dbPath, store.profile)
    if (read.status === 'ok') {
      databases += 1
      rows.push(...read.rows)
    } else if (read.status === 'error') {
      failures.push(store.profile)
    }
  }
  return databases === 0 && failures.length === 0
    ? { status: 'not-found', hermesHome: root }
    : { status: 'ok', rows, databases, failures }
}
