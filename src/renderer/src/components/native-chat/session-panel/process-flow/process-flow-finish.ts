import type {
  ProcessFlow,
  ProcessFlowColumnId,
  ProcessFlowInput,
  ProcessFlowReveal,
  ProcessFlowStep
} from './process-flow-types'

// This computer, then subagent lanes beside it, the cloud, the model server, then other hosts.
function columnOrder(id: ProcessFlowColumnId): number {
  if (id === 'here') {
    return 0
  }
  if (id.startsWith('agent:')) {
    return 1
  }
  return id === 'cloud' ? 2 : id === 'models' ? 3 : 4
}

// Every flow keeps these columns in place, so switching flows never moves the machines.
const FIXED_COLUMNS: readonly ProcessFlowColumnId[] = ['here', 'cloud', 'models']

export type ProcessFlowExtra = {
  reveal?: ProcessFlowReveal
  /** Names for the flow's own columns: SSH hosts and subagent lanes. */
  columnLabels?: readonly { column: ProcessFlowColumnId; label: string }[]
}

/** Seals a flow: its tone, calm passed and coming steps, and its columns in a stable order. */
export function finishProcessFlow(
  id: string,
  label: string,
  steps: ProcessFlowStep[],
  input: ProcessFlowInput,
  extra: ProcessFlowExtra = {}
): ProcessFlow {
  const { labels } = input
  const named = new Map((extra.columnLabels ?? []).map((entry) => [entry.column, entry.label]))
  const labelOf = (column: ProcessFlowColumnId): string => {
    if (column === 'here') {
      return labels.here
    }
    if (column === 'cloud') {
      return labels.cloud
    }
    if (column === 'models') {
      return labels.models
    }
    return named.get(column) ?? column.slice(column.indexOf(':') + 1)
  }
  const ids = [...new Set([...FIXED_COLUMNS, ...steps.map((step) => step.column)])]
  return {
    id,
    label,
    tone: steps.some((step) => step.state === 'now' && step.tone === 'attention')
      ? 'attention'
      : 'live',
    // Only the step the work sits on carries a warning; passed and coming steps stay calm.
    steps: steps.map((step) => (step.state === 'now' ? step : { ...step, tone: 'live' })),
    columns: ids
      .toSorted((a, b) => columnOrder(a) - columnOrder(b))
      .map((column) => ({ id: column, label: labelOf(column) })),
    reveal: extra.reveal
  }
}
