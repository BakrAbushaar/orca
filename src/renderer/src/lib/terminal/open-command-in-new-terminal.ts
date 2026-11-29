import { useAppStore } from '@/store/index'
import { persistAgentLaunchTabOrder } from '@/lib/agent-session/launch/pane/launch-agent-tab-order'

/** Strips trailing whitespace so the startup's own Enter is the only one sent. */
export function shellCommandForPaste(code: string): string {
  return code.replace(/\s+$/, '')
}

/**
 * Opens a new terminal tab in the active workspace and runs `command` there. Returns false when
 * there is no workspace to open it in or the command is empty.
 */
export function openCommandInNewTerminal(command: string): boolean {
  const text = shellCommandForPaste(command)
  const store = useAppStore.getState()
  const worktreeId = store.activeWorktreeId
  if (!worktreeId || !text) {
    return false
  }
  const tab = store.createTab(worktreeId, undefined, undefined, {
    pendingStartup: { command: text, delivery: 'terminal-paste' }
  })
  // Switch to terminal view like the + button; otherwise the chat keeps the new tab out of sight.
  store.setActiveTabType('terminal', worktreeId)
  // Persist appended order or reconciliation's terminals-first fallback moves the new tab to index zero.
  persistAgentLaunchTabOrder(worktreeId, tab.id)
  return true
}
