import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { chatPaneKey } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import { getActivePaneKeyForWorktree } from '../../sidebar/workspace-card/activity/focused-agent-row-highlight'
import {
  pickNativeChatSessionPanelEntry,
  useNativeChatSessionPanelEntries,
  type NativeChatSessionPanelEntry
} from './native-chat-session-panel-registry'

/**
 * The pane in focus. Reads the active tab itself when the tab-type flag names no pane, so a chat
 * tab picked in a split or another group still counts as focused.
 */
function focusedPaneKey(state: AppState): string | null {
  const worktreeId = state.activeWorktreeId
  if (!worktreeId) {
    return null
  }
  const byType = getActivePaneKeyForWorktree(state, worktreeId)
  if (byType) {
    return byType
  }
  const tab = state.getActiveTab(worktreeId)
  return tab?.contentType === 'agent-session' ? chatPaneKey(tab.entityId) : null
}

/** The Session tab's subject: the focused pane, and the chat it shows (else the workspace's latest). */
export function useSessionPanelFocus(): {
  paneKey: string | null
  entry: NativeChatSessionPanelEntry | null
} {
  const entries = useNativeChatSessionPanelEntries()
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  const paneKey = useAppStore(focusedPaneKey)
  return { paneKey, entry: pickNativeChatSessionPanelEntry(entries, paneKey, activeWorktreeId) }
}
