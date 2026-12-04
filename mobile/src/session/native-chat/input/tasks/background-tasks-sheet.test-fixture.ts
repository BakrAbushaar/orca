import type { AgentChildRowModel } from '../../../../../../src/shared/agent-status/presentation/agent-child-row-model'
import type { BackgroundTaskGroup } from '../../../../../../src/shared/agent-status/presentation/background-tasks/background-task-roster'

// The Background tasks sheet's reference roster: a running research workflow with four agents
// and two finished shells, the shape of Claude's own Background tasks sheet.
function row(id: string, over: Partial<AgentChildRowModel> = {}): AgentChildRowModel {
  return {
    id,
    kind: 'command',
    displayState: 'working',
    name: id,
    detail: null,
    firstObservedAt: 1_000,
    recencyAt: 1_000,
    canStop: true,
    settled: false,
    owned: [],
    ...over
  }
}

const workflow = row('qwen4-model-research', {
  kind: 'workflow',
  owned: [
    row('research:benchmarks', { kind: 'agent', totalTokens: 139_000 }),
    row('research:engine', { kind: 'agent', totalTokens: 121_400 }),
    row('research:uncensored', { kind: 'agent', totalTokens: 141_800 }),
    row('research:community', { kind: 'agent', totalTokens: 100_500 })
  ]
})

const finished = (id: string, settledAt: number): AgentChildRowModel =>
  row(id, { displayState: 'done', settled: true, settledAt })

export const BACKGROUND_TASKS_SHEET_GROUPS: BackgroundTaskGroup[] = [
  { kind: 'workflow', tasks: [{ row: workflow, state: 'working' }] },
  {
    kind: 'command',
    tasks: [
      { row: finished('Print the smallest READMEs', 5_000), state: 'done' },
      { row: finished('Fetch LM Studio pages and grep for app versions', 6_000), state: 'done' }
    ]
  }
]
