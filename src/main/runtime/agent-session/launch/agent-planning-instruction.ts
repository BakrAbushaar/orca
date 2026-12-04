// Orca docks the agent's task list above the composer; this asks for one on multi-step work and
// names each agent's own tool, since a vague "task or todo tool" left local models guessing.
const TOOL_STEPS = new Map<string, string>([
  [
    'claude',
    'create each task with TaskCreate (TodoWrite if that is the tool you have; if it is deferred, load ' +
      'it first with ToolSearch, query "select:TaskCreate,TaskUpdate") before you start, then use ' +
      'TaskUpdate to mark each one in_progress as you start it and completed as soon as it is done'
  ],
  [
    'codex',
    'call update_plan with every step before you start, then call it again to mark each step ' +
      'in_progress as you start it and completed as soon as it is done'
  ],
  [
    'hermes',
    'call the todo_list tool with the whole plan before you start (if todo_list is not loaded, call ' +
      'it through tool_call), then call it again with merge: true to mark each item in_progress as ' +
      'you start it and completed as soon as it is done'
  ]
])

const ANY_AGENT_STEPS =
  'write a short task list with your task or todo tool before you start, then mark each task in ' +
  'progress as you start it and completed as soon as it is done'

export function agentPlanningInstruction(agent: string): string {
  return (
    `Planning: for any request that takes more than one step, ${TOOL_STEPS.get(agent) ?? ANY_AGENT_STEPS}. ` +
    'Write the list before any other tool call, even when the steps look small. ' +
    'The user sees this list as a checklist under the chat, so keep it current. ' +
    'Skip it only for a single quick answer.'
  )
}

export function withPlanningInstruction(instructions: string | null, agent: string): string {
  const planning = agentPlanningInstruction(agent)
  return instructions ? `${instructions}\n\n${planning}` : planning
}
