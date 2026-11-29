import { expect, it } from 'vitest'
import { isShellFenceLanguage, shellCommandForPaste } from './open-command-in-new-terminal'

it('treats shell fence languages as runnable, case-insensitively', () => {
  for (const language of ['bash', 'sh', 'PowerShell', 'pwsh', 'cmd', 'zsh', 'console']) {
    expect(isShellFenceLanguage(language)).toBe(true)
  }
  for (const language of [undefined, '', 'ts', 'python', 'json', 'html']) {
    expect(isShellFenceLanguage(language)).toBe(false)
  }
})

it('drops trailing newlines so the pasted command waits for Enter', () => {
  expect(shellCommandForPaste('git status\n\n')).toBe('git status')
  expect(shellCommandForPaste('a \\n  b\n')).toBe('a \\n  b')
})
