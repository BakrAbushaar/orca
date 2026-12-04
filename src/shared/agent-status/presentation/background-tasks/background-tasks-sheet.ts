// The "Background tasks" sheet: the strip's rows split into what is running and what finished,
// each with the agents it owns and its token total (its own, else the sum of its agents').

import type { AgentChildRowModel } from '../agent-child-row-model'
import type { BackgroundTaskGroup } from './background-task-roster'

export type BackgroundTaskSheetCard = {
  row: AgentChildRowModel
  /** The agents this task owns, nested ones included: a workflow's agent table. */
  agents: AgentChildRowModel[]
  tokens: number | undefined
}

export type BackgroundTasksSheet = {
  running: BackgroundTaskSheetCard[]
  /** Newest first. */
  finished: BackgroundTaskSheetCard[]
}

function ownedAgents(row: AgentChildRowModel): AgentChildRowModel[] {
  return row.owned.flatMap((child) => [
    ...(child.kind === 'agent' ? [child] : []),
    ...ownedAgents(child)
  ])
}

function card(row: AgentChildRowModel): BackgroundTaskSheetCard {
  const agents = ownedAgents(row)
  const counted = agents.filter((agent) => agent.totalTokens !== undefined)
  const tokens =
    row.totalTokens ??
    (counted.length > 0
      ? counted.reduce((sum, agent) => sum + (agent.totalTokens ?? 0), 0)
      : undefined)
  return { row, agents, tokens }
}

export function buildBackgroundTasksSheet(
  groups: readonly BackgroundTaskGroup[]
): BackgroundTasksSheet {
  const cards = groups.flatMap((group) => group.tasks.map((entry) => card(entry.row)))
  const finishedAt = (entry: BackgroundTaskSheetCard): number =>
    entry.row.settledAt ?? entry.row.firstObservedAt
  return {
    running: cards.filter((entry) => !entry.row.settled),
    finished: cards
      .filter((entry) => entry.row.settled)
      .sort((left, right) => finishedAt(right) - finishedAt(left))
  }
}
