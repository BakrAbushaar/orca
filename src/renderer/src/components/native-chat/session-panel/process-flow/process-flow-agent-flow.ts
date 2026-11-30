import type { LocalTeamSessionRow } from '../../../../../../shared/local-team-usage/local-team-usage-types'
import { subagentModelLabel } from '../../../../../../shared/native-chat/transcript/subagents/native-chat-subagent-entry-detail'
import { formatSessionElapsed } from '../session-panel-format'
import { botSteps, isSlowBotRun } from './process-flow-bot-steps'
import { finishProcessFlow } from './process-flow-finish'
import { modelHop, toolStepText } from './process-flow-step-text'
import { turnSteps } from './process-flow-turn-steps'
import type {
  ProcessFlow,
  ProcessFlowAgent,
  ProcessFlowColumnId,
  ProcessFlowInput,
  ProcessFlowStep,
  ProcessFlowTone
} from './process-flow-types'

const LOCAL_TEAM_TOOL = 'hermes-team'

/** The single tool a status feed reports, for agents whose journal this window cannot read. */
function statusToolStep(
  agent: ProcessFlowAgent,
  column: ProcessFlowColumnId,
  running: boolean,
  input: ProcessFlowInput,
  elapsed: string
): ProcessFlowStep {
  const { t } = input
  return {
    id: 'tool',
    column,
    ...toolStepText(agent.toolName!, agent.toolInput),
    state: running ? 'now' : 'done',
    tone: 'live',
    facts: [
      [t('components.native-chat.sessionPanel.flow.tool', 'Tool'), agent.toolName!],
      ...(agent.toolInput
        ? [
            [
              t('components.native-chat.sessionPanel.flow.input', 'Input'),
              agent.toolInput.slice(0, 160)
            ] as const
          ]
        : []),
      [t('components.native-chat.sessionPanel.flow.running', 'Running'), elapsed]
    ]
  }
}

/** Puts a running bot task's Hermes and model-server steps right after the call that started it. */
function withBotSteps(
  steps: ProcessFlowStep[],
  run: LocalTeamSessionRow,
  input: ProcessFlowInput
): ProcessFlowStep[] {
  const index = steps.findLastIndex((step) => step.state === 'now' && step.title === 'ask_bot')
  const at = index === -1 ? steps.length : index + 1
  const before = steps
    .slice(0, at)
    .map((step, i) => (i === index ? { ...step, state: 'done' as const } : step))
  return [...before, ...botSteps(run, input), ...steps.slice(at)]
}

/**
 * One agent's work as a flow: you, the agent where it runs, its model, then each call of its
 * latest turn (subagents in their own lanes), and what comes next. Between turns it reads finished.
 */
export function agentFlow(
  agent: ProcessFlowAgent,
  run: LocalTeamSessionRow | null,
  input: ProcessFlowInput
): ProcessFlow {
  const { t, now, labels } = input
  const hostColumn: ProcessFlowColumnId = agent.host ? `host:${agent.host.id}` : 'here'
  const modelTitle = agent.model ? subagentModelLabel(agent.model) : agent.agentLabel
  const elapsed = formatSessionElapsed(now - agent.stateStartedAt)
  const tone: ProcessFlowTone =
    agent.needsYou || (run !== null && isSlowBotRun(run, now)) ? 'attention' : 'live'
  const turn = agent.turnCalls?.length ? turnSteps(agent.turnCalls, hostColumn, input) : null
  const toolRunning = turn ? turn.running : agent.working && Boolean(agent.toolName)
  const thinking = agent.working && !agent.needsYou && !toolRunning
  const hasCalls = Boolean(turn?.steps.length) || Boolean(agent.toolName)
  const modelStep = (
    id: string,
    detail: string,
    state: ProcessFlowStep['state']
  ): ProcessFlowStep => ({
    id,
    column: agent.thinksOn,
    hop: modelHop(agent),
    title: modelTitle,
    detail,
    state,
    tone,
    facts: [
      [t('components.native-chat.sessionPanel.flow.model', 'Model'), modelTitle],
      [
        t('components.native-chat.sessionPanel.flow.runsOn', 'Runs on'),
        agent.thinksOn === 'cloud' ? labels.cloud : labels.models
      ]
    ]
  })
  let steps: ProcessFlowStep[] = [
    {
      id: 'you',
      column: 'here',
      title: t('components.native-chat.sessionPanel.flow.you', 'You'),
      detail: agent.prompt || t('components.native-chat.sessionPanel.flow.prompt', 'prompt'),
      state: 'done',
      tone,
      facts: agent.prompt
        ? [
            [
              t('components.native-chat.sessionPanel.flow.prompt', 'prompt'),
              agent.prompt.slice(0, 160)
            ]
          ]
        : []
    },
    {
      id: 'agent',
      column: hostColumn,
      hop: agent.host ? 'SSH' : undefined,
      title: agent.workspace ?? agent.agentLabel,
      detail:
        agent.subagents > 0
          ? t(
              'components.native-chat.sessionPanel.flow.withSubagents',
              '{{agent}} · {{count}} subagents',
              {
                agent: agent.agentLabel,
                count: agent.subagents
              }
            )
          : agent.agentLabel,
      state: 'done',
      tone,
      facts: [
        [t('components.native-chat.sessionPanel.flow.agent', 'Agent'), agent.agentLabel],
        [
          t('components.native-chat.sessionPanel.flow.machine', 'Machine'),
          agent.host?.label ?? labels.here
        ],
        [t('components.native-chat.sessionPanel.flow.inState', 'In this state'), elapsed]
      ]
    },
    hasCalls
      ? modelStep(
          'model',
          t('components.native-chat.sessionPanel.flow.planned', 'planned the turn'),
          'done'
        )
      : modelStep(
          'model',
          thinking
            ? t('components.native-chat.sessionPanel.flow.thinking', 'thinking')
            : t('components.native-chat.sessionPanel.flow.answered', 'answered'),
          thinking ? 'now' : 'done'
        )
  ]
  if (turn) {
    steps.push(...turn.steps)
  } else if (agent.toolName) {
    steps.push(statusToolStep(agent, hostColumn, toolRunning, input, elapsed))
  }
  if (run) {
    steps = withBotSteps(steps, run, input)
  }
  const youStep = (
    id: string,
    detail: string,
    state: ProcessFlowStep['state']
  ): ProcessFlowStep => ({
    id,
    column: 'here',
    title: t('components.native-chat.sessionPanel.flow.you', 'You'),
    detail,
    state,
    tone,
    facts: []
  })
  if (agent.needsYou) {
    steps.push({
      ...youStep(
        'waiting',
        agent.interactivePrompt ??
          t('components.native-chat.sessionPanel.flow.needsYou', 'waiting for your answer'),
        'now'
      ),
      tone: 'attention',
      facts: [[t('components.native-chat.sessionPanel.flow.waitingFor', 'Waiting'), elapsed]]
    })
  } else if (agent.working) {
    if (hasCalls) {
      steps.push(
        modelStep(
          'model-after',
          thinking
            ? t('components.native-chat.sessionPanel.flow.thinking', 'thinking')
            : t('components.native-chat.sessionPanel.flow.readsResult', 'reads the result'),
          thinking ? 'now' : 'next'
        )
      )
    }
    steps.push(
      youStep('reply', t('components.native-chat.sessionPanel.flow.reply', 'reply'), 'next')
    )
  } else {
    if (hasCalls) {
      steps.push(
        modelStep(
          'model-after',
          t('components.native-chat.sessionPanel.flow.answered', 'answered'),
          'done'
        )
      )
    }
    steps.push(
      youStep('reply', t('components.native-chat.sessionPanel.flow.replied', 'replied'), 'done')
    )
  }
  return finishProcessFlow(
    `agent:${agent.paneKey}`,
    agent.workspace ?? agent.agentLabel,
    steps,
    input,
    {
      reveal: { paneKey: agent.paneKey },
      columnLabels: [
        ...(agent.host
          ? [{ column: `host:${agent.host.id}` as const, label: agent.host.label }]
          : []),
        ...(turn?.lanes ?? [])
      ]
    }
  )
}

/** Whether a running agent's current call is a local bot task. */
export function agentWaitsOnBot(agent: ProcessFlowAgent): boolean {
  if (agent.needsYou || !agent.working) {
    return false
  }
  if (agent.turnCalls?.length) {
    return agent.turnCalls.some(
      (item) =>
        item.body.kind === 'tool-call' &&
        item.body.state === 'running' &&
        item.body.name.includes(LOCAL_TEAM_TOOL)
    )
  }
  return agent.toolName?.includes(LOCAL_TEAM_TOOL) ?? false
}
