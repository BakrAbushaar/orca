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
