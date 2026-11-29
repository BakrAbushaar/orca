import { useAppStore } from '@/store/index'
import { persistAgentLaunchTabOrder } from '@/lib/agent-session/launch/pane/launch-agent-tab-order'

/** Fence languages whose code is a command to type into a shell. */
const SHELL_FENCE_LANGUAGES = new Set([
  'sh',
  'bash',
  'zsh',
  'fish',
  'shell',
  'shellscript',
  'console',
  'terminal',
  'powershell',
  'pwsh',
  'ps',
  'ps1',
  'cmd',
  'bat',
  'batch'
])

export function isShellFenceLanguage(language: string | undefined): boolean {
  return language !== undefined && SHELL_FENCE_LANGUAGES.has(language.trim().toLowerCase())
}

/** Strips a trailing newline so the pasted command waits on the prompt instead of running. */
export function shellCommandForPaste(code: string): string {
  return code.replace(/\s+$/, '')
}

/**
 * Opens a new terminal tab in the active workspace and pastes `command` at its prompt without
 * pressing Enter, so the user reviews it and runs it themselves. Returns false when there is no
 * workspace to open it in or the command is empty.
 */
export function openCommandInNewTerminal(command: string): boolean {
  const text = shellCommandForPaste(command)
  const store = useAppStore.getState()
  const worktreeId = store.activeWorktreeId
  if (!worktreeId || !text) {
    return false
  }
  const tab = store.createTab(worktreeId, undefined, undefined, {
    pendingStartup: { command: text, delivery: 'terminal-paste', submit: false }
  })
  // Switch to terminal view like the + button; otherwise the chat keeps the new tab out of sight.
  store.setActiveTabType('terminal', worktreeId)
  // Persist appended order or reconciliation's terminals-first fallback moves the new tab to index zero.
  persistAgentLaunchTabOrder(worktreeId, tab.id)
  return true
}
