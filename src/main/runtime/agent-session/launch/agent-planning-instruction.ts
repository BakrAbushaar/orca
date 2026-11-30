/** Orca docks the agent's task list above the composer; this asks for one on multi-step work. */
export const AGENT_PLANNING_INSTRUCTION =
  'Planning: when a request needs more than one step, first write a short task list with your task or todo tool, ' +
  'then mark each task in progress as you start it and completed when it is done. The user sees the list as a ' +
  'checklist. Skip it for a single quick answer.'

export function withPlanningInstruction(instructions: string | null): string {
  return instructions
    ? `${instructions}\n\n${AGENT_PLANNING_INSTRUCTION}`
    : AGENT_PLANNING_INSTRUCTION
}
