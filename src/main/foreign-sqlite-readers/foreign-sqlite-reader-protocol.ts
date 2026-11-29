// Keep this Electron-free so both worker and main-process clients can import it.

import type { OpenCodeSessionCursor } from './opencode-binder-sessions-result'
import type { OpenCodePromptFailureQuery } from './opencode-prompt-failure-result'

type CursorProfileRequest = {
  id: number
  kind: 'cursorProfile'
  dbPath: string
}

type OpenCodeBinderSessionsRequest = {
  id: number
  kind: 'openCodeBinderSessions'
  dbPath: string
  cursor: OpenCodeSessionCursor
}

type OpenCodePromptFailureRequest = OpenCodePromptFailureQuery & {
  id: number
  kind: 'openCodePromptFailure'
}

type OpenCodeGoCredentialRequest = {
  id: number
  kind: 'openCodeGoCredential'
  dbPath: string
}

type LocalTeamSessionsRequest = {
  id: number
  kind: 'localTeamSessions'
  /** Null: the default Hermes home, resolved in the worker. */
  hermesHome: string | null
}

export type ForeignSqliteReaderRequest =
  | CursorProfileRequest
  | LocalTeamSessionsRequest
  | OpenCodeBinderSessionsRequest
  | OpenCodePromptFailureRequest
  | OpenCodeGoCredentialRequest

export type ForeignSqliteReaderKind = ForeignSqliteReaderRequest['kind']

export type ForeignSqliteReaderResponse =
  | { id: number; ok: true; value: unknown }
  | { id: number; ok: false; error: string }
