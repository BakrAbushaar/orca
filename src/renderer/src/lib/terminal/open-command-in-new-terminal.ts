import { useAppStore } from '@/store/index'
import { persistAgentLaunchTabOrder } from '@/lib/agent-session/launch/pane/launch-agent-tab-order'
import {
  getRemoteConnectionIdForWorktree,
  isWindowsRendererRuntime
} from '@/store/terminals/tabs/creation/terminal-workspace-routing'
import { windowsShellForFence } from './shell-fence-languages'

/** Strips trailing whitespace so the startup's own Enter is the only one sent. */
export function shellCommandForPaste(code: string): string {
  return code.replace(/\s+$/, '')
}

/**
 * Opens a new terminal tab in the active workspace and runs `command` there, in the Windows shell
 * the fence's `language` names (PowerShell, cmd) when the workspace runs on Windows. Returns the new
 * tab's id, or null when there is no workspace to open it in or the command is empty.
 */
export function openCommandInNewTerminal(command: string, language?: string): string | null {
  const text = shellCommandForPaste(command)
  const store = useAppStore.getState()
  const worktreeId = store.activeWorktreeId
  if (!worktreeId || !text) {
    return null
  }
  // A local Mac/Linux shell would take the override literally; remote hosts drop it unless Windows.
  const shell =
    isWindowsRendererRuntime() || getRemoteConnectionIdForWorktree(store, worktreeId)
      ? windowsShellForFence(language)
      : undefined
  const tab = store.createTab(worktreeId, undefined, shell, {
    pendingStartup: { command: text, delivery: 'terminal-paste' }
  })
  // Switch to terminal view like the + button; otherwise the chat keeps the new tab out of sight.
  store.setActiveTabType('terminal', worktreeId)
  // Persist appended order or reconciliation's terminals-first fallback moves the new tab to index zero.
  persistAgentLaunchTabOrder(worktreeId, tab.id)
  return tab.id
}
