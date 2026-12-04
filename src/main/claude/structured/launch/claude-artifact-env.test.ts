import { describe, expect, it } from 'vitest'
import { withClaudeToolDefaults } from './claude-artifact-env'

describe('Claude tool defaults', () => {
  it('turns on the Artifact and task tools', () => {
    expect(withClaudeToolDefaults({ A: 'x' }, 'linux')).toEqual({
      A: 'x',
      CLAUDE_CODE_ARTIFACT: '1',
      CLAUDE_CODE_ENABLE_TODO_TOOLS: '1'
    })
  })

  it("keeps the user's own choice, case-insensitively on Windows", () => {
    expect(withClaudeToolDefaults({ claude_code_artifact: '0' }, 'win32')).toEqual({
      claude_code_artifact: '0',
      CLAUDE_CODE_ENABLE_TODO_TOOLS: '1'
    })
    expect(withClaudeToolDefaults({ CLAUDE_CODE_ENABLE_TODO_TOOLS: '0' }, 'darwin')).toEqual({
      CLAUDE_CODE_ENABLE_TODO_TOOLS: '0',
      CLAUDE_CODE_ARTIFACT: '1'
    })
  })
})
