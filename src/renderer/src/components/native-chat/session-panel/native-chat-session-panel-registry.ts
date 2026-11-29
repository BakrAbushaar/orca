import { useEffect, useSyncExternalStore } from 'react'
import type { NativeChatContextUsageSummary } from '../../../../../shared/native-chat/native-chat-context-usage-summary'
import {
  useNativeChatSessionMenuSource,
  type NativeChatSessionMenuSource
} from '../session-menu/use-native-chat-session-menu-source'
import type { NativeChatStructuredComposerTransport } from '../composer/submit/native-chat-structured-composer-transport'

/** What a mounted composer knows about its chat, for the right sidebar's Session tab. */
export type NativeChatSessionPanelEntry = {
  paneKey: string
  source: NativeChatSessionMenuSource
  contextUsage: NativeChatContextUsageSummary | null
  /** Publish order, so the latest chat in a workspace wins when no pane is focused. */
  seq: number
}

// Why a module store: the transport (with its /mcp opener) lives in each composer, not in the app store.
let entries: ReadonlyMap<string, NativeChatSessionPanelEntry> = new Map()
let nextSeq = 1
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

export function publishNativeChatSessionPanelEntry(
  paneKey: string,
  value: Pick<NativeChatSessionPanelEntry, 'source' | 'contextUsage'> | null
): void {
  const next = new Map(entries)
  if (value) {
    const previous = entries.get(paneKey)
    // A context update on the same chat keeps its place; a new chat moves to the front.
    const seq =
      previous && previous.source.sessionId === value.source.sessionId ? previous.seq : nextSeq++
    next.set(paneKey, { paneKey, ...value, seq })
  } else if (entries.has(paneKey)) {
    next.delete(paneKey)
  } else {
    return
  }
  entries = next
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getEntries = (): ReadonlyMap<string, NativeChatSessionPanelEntry> => entries

/** The focused pane's chat, else the latest chat published for that workspace. */
export function pickNativeChatSessionPanelEntry(
  all: ReadonlyMap<string, NativeChatSessionPanelEntry>,
  focusedPaneKey: string | null,
  worktreeId: string | null
): NativeChatSessionPanelEntry | null {
  const focused = focusedPaneKey ? all.get(focusedPaneKey) : undefined
  if (focused) {
    return focused
  }
  if (!worktreeId) {
    return null
  }
  let latest: NativeChatSessionPanelEntry | null = null
  for (const entry of all.values()) {
    if (entry.source.worktreeId === worktreeId && (!latest || entry.seq > latest.seq)) {
      latest = entry
    }
  }
  return latest
}

export function useNativeChatSessionPanelEntries(): ReadonlyMap<
  string,
  NativeChatSessionPanelEntry
> {
  return useSyncExternalStore(subscribe, getEntries, getEntries)
}

/** Lets the Session tab follow this composer's chat while it is mounted. */
export function usePublishNativeChatSessionPanelEntry(
  paneKey: string,
  source: NativeChatSessionMenuSource | null,
  contextUsage: NativeChatContextUsageSummary | null
): void {
  useEffect(() => {
    if (!source) {
      return
    }
    publishNativeChatSessionPanelEntry(paneKey, { source, contextUsage })
  }, [paneKey, source, contextUsage])
  useEffect(() => {
    if (!source) {
      return
    }
    return () => publishNativeChatSessionPanelEntry(paneKey, null)
  }, [paneKey, source])
}

/** The composer's session menu source, also published so the Session tab can follow this chat. */
export function useSessionPanelSource(
  paneKey: string,
  transport: NativeChatStructuredComposerTransport | null | undefined,
  contextUsage: NativeChatContextUsageSummary | null,
  agent?: string
): NativeChatSessionMenuSource | null {
  const source = useNativeChatSessionMenuSource(transport, agent)
  usePublishNativeChatSessionPanelEntry(paneKey, source, contextUsage)
  return source
}
