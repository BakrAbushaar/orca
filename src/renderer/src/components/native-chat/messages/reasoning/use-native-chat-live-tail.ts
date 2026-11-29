import { useMemo } from 'react'
import type { AgentJournalRenderItem } from '../../../../../../shared/agent-session/journal/agent-session-journal-types'
import {
  selectNativeChatLiveTool,
  type NativeChatLiveTool
} from '../../../../../../shared/native-chat/transcript/turns/native-chat-live-tool'

/** What the live tail line adds to its label: the turn's clock and the root agent's running calls. */
export type NativeChatLiveTail = {
  /** When the live turn started; null hides the clock until the host stamps it. */
  startedAt: number | null
  liveTool: NativeChatLiveTool | null
}

/** Reads running calls only while the root conversation shows a live line. */
export function useNativeChatLiveTail(args: {
  live: boolean
  journalItems: readonly AgentJournalRenderItem[] | undefined
  startedAt: number | null | undefined
}): NativeChatLiveTail {
  const { live, journalItems } = args
  const startedAt = args.startedAt ?? null
  const liveTool = useMemo(
    () => (live ? selectNativeChatLiveTool(journalItems) : null),
    [live, journalItems]
  )
  return useMemo(() => ({ startedAt, liveTool }), [startedAt, liveTool])
}
