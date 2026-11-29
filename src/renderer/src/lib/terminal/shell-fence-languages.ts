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

// Windows PowerShell always ships; pwsh may not be installed, so pwsh fences run there too.
const WINDOWS_SHELL_BY_FENCE: ReadonlyMap<string, string> = new Map([
  ['powershell', 'powershell.exe'],
  ['pwsh', 'powershell.exe'],
  ['ps', 'powershell.exe'],
  ['ps1', 'powershell.exe'],
  ['cmd', 'cmd.exe'],
  ['bat', 'cmd.exe'],
  ['batch', 'cmd.exe']
])

/** The Windows shell a fence's command is written for; POSIX fences keep the user's default shell. */
export function windowsShellForFence(language: string | undefined): string | undefined {
  return language === undefined
    ? undefined
    : WINDOWS_SHELL_BY_FENCE.get(language.trim().toLowerCase())
}
