import { describe, expect, it } from 'vitest'
import type { NativeChatContextUsageSummary } from '../../../../../shared/native-chat/native-chat-context-usage-summary'
import {
  pickNativeChatSessionPanelEntry,
  publishNativeChatSessionPanelEntry,
  type NativeChatSessionPanelEntry
} from './native-chat-session-panel-registry'

/** One published composer pane; the worktree is what ties a chat to the Session tab's workspace. */
function panelEntry(
  paneKey: string,
  sessionId: string,
  worktreeId: string | undefined,
  seq: number,
  contextUsage: NativeChatContextUsageSummary | null = null
): NativeChatSessionPanelEntry {
  return {
    paneKey,
    source: { sessionId, target: { kind: 'local' }, worktreeId },
    contextUsage,
    seq
  }
}

function panelMap(
  ...entries: readonly NativeChatSessionPanelEntry[]
): Map<string, NativeChatSessionPanelEntry> {
  return new Map(entries.map((entry) => [entry.paneKey, entry]))
}

describe('pickNativeChatSessionPanelEntry', () => {
  it('prefers the focused pane over a newer chat in the same workspace', () => {
    const entries = panelMap(
      panelEntry('pane-a', 's1', 'w1', 3),
      panelEntry('pane-b', 's2', 'w1', 9)
    )

    expect(pickNativeChatSessionPanelEntry(entries, 'pane-a', 'w1')).toBe(entries.get('pane-a'))
  })

  it('keeps the focused pane even when its chat belongs to another workspace', () => {
    const entries = panelMap(
      panelEntry('pane-a', 's1', 'w2', 3),
      panelEntry('pane-b', 's2', 'w1', 9)
    )

    expect(pickNativeChatSessionPanelEntry(entries, 'pane-a', 'w1')).toBe(entries.get('pane-a'))
  })

  it('falls back to the highest-seq chat of the workspace when the focused pane is gone', () => {
    const entries = panelMap(
      panelEntry('pane-a', 's1', 'w1', 2),
      panelEntry('pane-b', 's2', 'w1', 7),
      // A newer chat in another workspace must not win the fallback.
      panelEntry('pane-c', 's3', 'w2', 9)
    )

    expect(pickNativeChatSessionPanelEntry(entries, 'pane-gone', 'w1')).toBe(entries.get('pane-b'))
    // No focused pane at all takes the same path.
    expect(pickNativeChatSessionPanelEntry(entries, null, 'w1')).toBe(entries.get('pane-b'))
  })

  it('reads seq order regardless of insertion order', () => {
    const entries = panelMap(
      panelEntry('pane-newest-first', 's2', 'w1', 7),
      panelEntry('pane-oldest', 's1', 'w1', 4)
    )

    expect(pickNativeChatSessionPanelEntry(entries, null, 'w1')).toBe(
      entries.get('pane-newest-first')
    )
  })

  it('returns null with no focused match and no workspace to scope the search', () => {
    const entries = panelMap(panelEntry('pane-a', 's1', 'w1', 3))

    expect(pickNativeChatSessionPanelEntry(entries, 'pane-gone', null)).toBeNull()
    expect(pickNativeChatSessionPanelEntry(entries, null, null)).toBeNull()
  })

  it('returns null when every entry belongs to another workspace', () => {
    const entries = panelMap(
      panelEntry('pane-a', 's1', 'w2', 3),
      // A chat that never reported a worktree is not a match either.
      panelEntry('pane-b', 's2', undefined, 9)
    )

    expect(pickNativeChatSessionPanelEntry(entries, null, 'w1')).toBeNull()
    expect(pickNativeChatSessionPanelEntry(entries, 'pane-gone', 'w1')).toBeNull()
  })

  it('returns null for an empty registry', () => {
    const entries = new Map<string, NativeChatSessionPanelEntry>()

    expect(pickNativeChatSessionPanelEntry(entries, 'pane-a', 'w1')).toBeNull()
  })
})

describe('publishNativeChatSessionPanelEntry', () => {
  it('ignores a teardown for a paneKey that was never published', () => {
    // The published map is only readable through useNativeChatSessionPanelEntries, so the seq
    // ordering publish maintains cannot be asserted from a unit test without React.
    expect(() => publishNativeChatSessionPanelEntry('pane-never-published', null)).not.toThrow()
  })
})
