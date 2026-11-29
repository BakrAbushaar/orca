import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import type { LocalTeamSessionRow } from '../../shared/local-team-usage/local-team-usage-types'

export type LocalTeamStoreRead =
  | { status: 'missing' }
  | { status: 'error'; error: string }
  | { status: 'ok'; rows: LocalTeamSessionRow[] }

export type LocalTeamSessionsReadResult =
  | { status: 'not-found'; hermesHome: string }
  | { status: 'error'; error: string }
  | { status: 'ok'; rows: LocalTeamSessionRow[]; databases: number; failures: string[] }

export function localTeamSessionsReadFailure(): LocalTeamSessionsReadResult {
  return { status: 'error', error: 'Unable to read the Hermes session store' }
}

const rowSchema = lazyZodSchema(() =>
  z.object({
    profile: z.string(),
    id: z.string(),
    source: z.string(),
    model: z.string().nullable(),
    startedAt: z.number(),
    endedAt: z.number().nullable(),
    inputTokens: z.number(),
    outputTokens: z.number(),
    toolCalls: z.number(),
    title: z.string().nullable(),
    briefChars: z.number(),
    answerChars: z.number()
  })
)
const resultSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    z.object({ status: z.literal('not-found'), hermesHome: z.string() }),
    z.object({ status: z.literal('error'), error: z.string() }),
    z.object({
      status: z.literal('ok'),
      rows: z.array(rowSchema),
      databases: z.number(),
      failures: z.array(z.string())
    })
  ])
)

// Validate structured-clone replies at the worker boundary.
export function parseLocalTeamSessionsReadResult(
  value: unknown
): LocalTeamSessionsReadResult | null {
  const parsed = resultSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}
