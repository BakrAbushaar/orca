import { expect, it } from 'vitest'
import { powershellNativeArg, screenAgentCommand } from './screen-agent-command'

it('quotes a task so PowerShell 5.1 passes it to python as one literal argument', () => {
  expect(powershellNativeArg(`it's $HOME and "quoted"\nnext line\\`)).toBe(
    `'it''s $HOME and \\"quoted\\" next line'`
  )
  expect(screenAgentCommand('Read question 2', 'Chrome')).toBe(
    `python "$env:USERPROFILE\\LocalAI\\scripts\\screen_agent.py" --app 'Chrome' 'Read question 2'`
  )
})
