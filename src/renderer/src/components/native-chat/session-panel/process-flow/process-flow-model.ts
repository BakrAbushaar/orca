import type { LocalTeamSessionRow } from '../../../../../../shared/local-team-usage/local-team-usage-types'
import { subagentModelLabel } from '../../../../../../shared/native-chat/transcript/subagents/native-chat-subagent-entry-detail'
import { formatSessionElapsed } from '../session-panel-format'
import { botSteps, isSlowBotRun } from './process-flow-bot-steps'
import type {
  ProcessFlow,
  ProcessFlowAgent,
  ProcessFlowColumnId,
  ProcessFlowInput,
  ProcessFlowReveal,
  ProcessFlowStep,
  ProcessFlowTone
} from './process-flow-types'
import { terminalFlowParts } from './process-flow-terminal-steps'

const LOCAL_TEAM_TOOL = 'hermes-team'
const COLUMN_ORDER = (id: ProcessFlowColumnId): number =>
  id === 'here' ? 0 : id.startsWith('host:') ? 1 : id === 'cloud' ? 2 : 3

function botProfileFromInput(toolInput: string | undefined): string | null {
  return toolInput ? (/"bot"\s*:\s*"([\w-]+)"/.exec(toolInput)?.[1] ?? null) : null
}

/** mcp__hermes-team__ask_bot reads as "ask_bot", detailed "deep · <task>"; other tools keep their input. */
function toolStepText(toolName: string, toolInput = ''): { title: string; detail: string } {
  const mcp = /^mcp__(.+?)__(.+)$/.exec(toolName)
  if (!mcp) {
    return { title: toolName, detail: toolInput }
  }
  const bot = botProfileFromInput(toolInput)
  const task = /"task"\s*:\s*"([^"]*)/.exec(toolInput)?.[1]
  const detail = bot ? [bot, task].filter(Boolean).join(' · ') : toolInput || mcp[1]!
  return { title: mcp[2]!, detail }
}

function columnsFor(
  steps: readonly ProcessFlowStep[],
  labelOf: (id: ProcessFlowColumnId) => string
) {
  const ids = [...new Set(steps.map((step) => step.column))]
  return ids
    .sort((a, b) => COLUMN_ORDER(a) - COLUMN_ORDER(b))
    .map((id) => ({ id, label: labelOf(id) }))
}

function agentFlow(
  agent: ProcessFlowAgent,
  run: LocalTeamSessionRow | null,
  input: ProcessFlowInput
): ProcessFlow {
  const { t, now, labels } = input
  const hostColumn: ProcessFlowColumnId = agent.host ? `host:${agent.host.id}` : 'here'
  const modelTitle = agent.model ? subagentModelLabel(agent.model) : agent.agentLabel
  const elapsed = formatSessionElapsed(now - agent.stateStartedAt)
  const attention = agent.needsYou || (run !== null && isSlowBotRun(run, now))
  const tone: ProcessFlowTone = attention ? 'attention' : 'live'
  const thinking = !agent.needsYou && !agent.toolName
  const steps: ProcessFlowStep[] = [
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
    {
      id: 'model',
      column: agent.thinksOn,
      title: modelTitle,
      detail: thinking
        ? t('components.native-chat.sessionPanel.flow.thinking', 'thinking')
        : t('components.native-chat.sessionPanel.flow.decided', 'decided the next step'),
      state: thinking ? 'now' : 'done',
      tone,
      facts: [
        [t('components.native-chat.sessionPanel.flow.model', 'Model'), modelTitle],
        [
          t('components.native-chat.sessionPanel.flow.runsOn', 'Runs on'),
          agent.thinksOn === 'cloud' ? labels.cloud : labels.models
        ]
      ]
    }
  ]
  if (agent.needsYou) {
    steps.push({
      id: 'waiting',
      column: 'here',
      title: t('components.native-chat.sessionPanel.flow.you', 'You'),
      detail:
        agent.interactivePrompt ??
        t('components.native-chat.sessionPanel.flow.needsYou', 'waiting for your answer'),
      state: 'now',
      tone: 'attention',
      facts: [[t('components.native-chat.sessionPanel.flow.waitingFor', 'Waiting'), elapsed]]
    })
    return finish(
      `agent:${agent.paneKey}`,
      agent.workspace ?? agent.agentLabel,
      steps,
      input,
      agentExtra(agent)
    )
  }
  if (agent.toolName) {
    steps.push({
      id: 'tool',
      column: hostColumn,
      ...toolStepText(agent.toolName, agent.toolInput),
      state: run ? 'done' : 'now',
      tone,
      facts: [
        [t('components.native-chat.sessionPanel.flow.tool', 'Tool'), agent.toolName],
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
    })
    if (run) {
      steps.push(...botSteps(run, input))
    }
  }
  steps.push(
    {
      id: 'model-after',
      column: agent.thinksOn,
      title: modelTitle,
      detail: t('components.native-chat.sessionPanel.flow.readsResult', 'reads the result'),
      state: 'next',
      tone,
      facts: []
    },
    {
      id: 'reply',
      column: 'here',
      title: t('components.native-chat.sessionPanel.flow.you', 'You'),
      detail: t('components.native-chat.sessionPanel.flow.reply', 'reply'),
      state: 'next',
      tone,
      facts: []
    }
  )
  // Thinking without a tool goes straight to the reply.
  if (thinking) {
    steps.splice(-2, 1)
  }
  return finish(
    `agent:${agent.paneKey}`,
    agent.workspace ?? agent.agentLabel,
    steps,
    input,
    agentExtra(agent)
  )
}

function finish(
  id: string,
  label: string,
  steps: ProcessFlowStep[],
  input: ProcessFlowInput,
  extra: {
    reveal?: ProcessFlowReveal
    host?: { column: ProcessFlowColumnId; label: string } | null
  } = {}
): ProcessFlow {
  const { labels } = input
  return {
    id,
    label,
    tone: steps.some((step) => step.state === 'now' && step.tone === 'attention')
      ? 'attention'
      : 'live',
    // Only the step the work sits on carries a warning; passed and coming steps stay calm.
    steps: steps.map((step) => (step.state === 'now' ? step : { ...step, tone: 'live' })),
    columns: columnsFor(steps, (column) => {
      if (column === 'here') {
        return labels.here
      }
      if (column === 'cloud') {
        return labels.cloud
      }
      if (column === 'models') {
        return labels.models
      }
      return extra.host?.column === column ? extra.host.label : column.slice('host:'.length)
    }),
    reveal: extra.reveal
  }
}

function agentExtra(agent: ProcessFlowAgent) {
  return {
    reveal: { paneKey: agent.paneKey },
    host: agent.host ? { column: `host:${agent.host.id}` as const, label: agent.host.label } : null
  }
}

// Idle shells are the terminal waiting, not work worth a flow.
const SHELLS = new Set([
  'pwsh',
  'powershell',
  'cmd',
  'bash',
  'zsh',
  'fish',
  'sh',
  'dash',
  'nu',
  'wsl'
])

/** Fills the model server's real name and loaded model from the machine checks. */
function withMachineFacts(input: ProcessFlowInput): ProcessFlowInput {
  const server = input.machines?.find((machine) => machine.modelServer)
  return server
    ? {
        ...input,
        labels: { ...input.labels, models: server.label },
        loadedModel: server.modelServer?.loadedModel ?? input.loadedModel
      }
    : input
}

/** Every running agent and local bot task as a flow across the machines it touches; needs-you first. */
export function buildProcessFlows(rawInput: ProcessFlowInput): ProcessFlow[] {
  const input = withMachineFacts(rawInput)
  const unclaimed = [...input.runs]
  const claim = (profile: string | null): LocalTeamSessionRow | null => {
    const index = unclaimed.findIndex((run) => profile === null || run.profile === profile)
    return index === -1 ? null : (unclaimed.splice(index, 1)[0] ?? null)
  }
  const flows = input.agents.map((agent) => {
    const waitsOnBot = !agent.needsYou && (agent.toolName?.includes(LOCAL_TEAM_TOOL) ?? false)
    return agentFlow(agent, waitsOnBot ? claim(botProfileFromInput(agent.toolInput)) : null, input)
  })
  for (const run of unclaimed) {
    const steps = botSteps(run, input)
    steps.push({
      id: `${run.id}:answer`,
      column: 'here',
      title: input.t('components.native-chat.sessionPanel.flow.answer', 'Answer'),
      detail: input.t(
        'components.native-chat.sessionPanel.flow.backToCaller',
        'back to the caller'
      ),
      state: 'next',
      tone: 'live',
      facts: []
    })
    flows.push(finish(`bot:${run.profile}:${run.id}`, `Hermes · ${run.profile}`, steps, input))
  }
  for (const terminal of input.terminals ?? []) {
    if (!terminal.sshTarget && SHELLS.has(terminal.program)) {
      continue
    }
    const parts = terminalFlowParts(terminal, input)
    flows.push(
      finish(`terminal:${terminal.sessionId}`, parts.label, parts.steps, input, {
        reveal: terminal.paneKey
          ? { paneKey: terminal.paneKey, worktreeId: terminal.worktreeId }
          : undefined,
        host: parts.host
      })
    )
  }
  return flows.sort((a, b) => Number(b.tone === 'attention') - Number(a.tone === 'attention'))
}
