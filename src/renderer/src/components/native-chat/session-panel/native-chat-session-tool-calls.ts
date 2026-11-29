import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'

// Why a module store: the journal lives in each chat's session hook, and the Session tab only needs
// its tool calls, so a streamed reply's text never reaches the tab.
const EMPTY: readonly AgentJournalRenderItem[] = []
let calls: ReadonlyMap<string, readonly AgentJournalRenderItem[]> = new Map()
const listeners = new Set<() => void>()

function publish(sessionId: string, value: readonly AgentJournalRenderItem[] | null): void {
  const next = new Map(calls)
  if (value) {
    next.set(sessionId, value)
  } else if (!next.delete(sessionId)) {
    return
  }
  calls = next
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Publishes a chat's tool calls while its session hook is mounted; a text delta publishes nothing. */
export function usePublishNativeChatToolCalls(
  sessionId: string | undefined,
  items: readonly AgentJournalRenderItem[]
): void {
  const { toolCalls, signature } = useMemo(() => {
    const found = items.filter((item) => item.body.kind === 'tool-call')
    return {
      toolCalls: found,
      signature: found.map((item) => `${item.itemId}:${item.revision}`).join(',')
    }
  }, [items])
  useEffect(() => {
    if (!sessionId) {
      return
    }
    publish(sessionId, toolCalls)
    // Only a change in the calls themselves republishes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, signature])
  useEffect(() => {
    if (!sessionId) {
      return
    }
    return () => publish(sessionId, null)
  }, [sessionId])
}

export function useNativeChatToolCalls(sessionId: string): readonly AgentJournalRenderItem[] {
  const read = (): readonly AgentJournalRenderItem[] => calls.get(sessionId) ?? EMPTY
  return useSyncExternalStore(subscribe, read, read)
}
