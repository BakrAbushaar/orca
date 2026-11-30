import type { LocalTeamSessionRow } from '../../../../../../shared/local-team-usage/local-team-usage-types'
import { agentFlow, agentWaitsOnBot } from './process-flow-agent-flow'
import { botSteps } from './process-flow-bot-steps'
import { finishProcessFlow } from './process-flow-finish'
import { botProfileFromInput } from './process-flow-step-text'
import { terminalFlowParts } from './process-flow-terminal-steps'
import type { ProcessFlow, ProcessFlowAgent, ProcessFlowInput } from './process-flow-types'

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

/** Which bot the agent's running local-team call asked for, from its journal call or status preview. */
function requestedBot(agent: ProcessFlowAgent): string | null {
  const call = agent.turnCalls?.findLast(
    (item) => item.body.kind === 'tool-call' && item.body.state === 'running'
  )
  const input =
    call?.body.kind === 'tool-call' ? JSON.stringify(call.body.input ?? '') : agent.toolInput
  return botProfileFromInput(input)
}

/** Every agent, local bot task and busy terminal as a flow across the machines it touches; needs-you first. */
export function buildProcessFlows(rawInput: ProcessFlowInput): ProcessFlow[] {
  const input = withMachineFacts(rawInput)
  const unclaimed = [...input.runs]
  const claim = (profile: string | null): LocalTeamSessionRow | null => {
    const index = unclaimed.findIndex((run) => profile === null || run.profile === profile)
    return index === -1 ? null : (unclaimed.splice(index, 1)[0] ?? null)
  }
  const flows = input.agents.map((agent) =>
    agentFlow(agent, agentWaitsOnBot(agent) ? claim(requestedBot(agent)) : null, input)
  )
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
    flows.push(
      finishProcessFlow(`bot:${run.profile}:${run.id}`, `Hermes · ${run.profile}`, steps, input)
    )
  }
  for (const terminal of input.terminals ?? []) {
    if (!terminal.sshTarget && SHELLS.has(terminal.program)) {
      continue
    }
    const parts = terminalFlowParts(terminal, input)
    flows.push(
      finishProcessFlow(`terminal:${terminal.sessionId}`, parts.label, parts.steps, input, {
        reveal: terminal.paneKey
          ? { paneKey: terminal.paneKey, worktreeId: terminal.worktreeId }
          : undefined,
        columnLabels: parts.host ? [parts.host] : []
      })
    )
  }
  return flows.sort((a, b) => Number(b.tone === 'attention') - Number(a.tone === 'attention'))
}
