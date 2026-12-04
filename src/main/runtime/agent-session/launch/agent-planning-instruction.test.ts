import { describe, expect, it } from 'vitest'
import { agentPlanningInstruction, withPlanningInstruction } from './agent-planning-instruction'

describe('planning instruction', () => {
  it("names each agent's own task tool", () => {
    expect(agentPlanningInstruction('claude')).toContain('TaskCreate')
    expect(agentPlanningInstruction('claude')).toContain('ToolSearch')
    expect(agentPlanningInstruction('codex')).toContain('update_plan')
    expect(agentPlanningInstruction('hermes')).toContain('todo_list')
    expect(agentPlanningInstruction('hermes')).toContain('tool_call')
    expect(agentPlanningInstruction('opencode')).toContain('your task or todo tool')
  })

  it('follows the agent instructions when there are any', () => {
    expect(withPlanningInstruction(null, 'hermes')).toBe(agentPlanningInstruction('hermes'))
    expect(withPlanningInstruction('Be brief.', 'claude')).toBe(
      `Be brief.\n\n${agentPlanningInstruction('claude')}`
    )
  })
})
