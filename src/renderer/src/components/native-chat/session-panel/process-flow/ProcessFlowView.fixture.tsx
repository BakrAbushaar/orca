import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { translate } from '@/i18n/i18n'
import type { LocalTeamSessionRow } from '../../../../../../shared/local-team-usage/local-team-usage-types'
import { buildProcessFlows } from './process-flow-model'
import type { ProcessFlowAgent } from './process-flow-types'
import { ProcessFlowView } from './ProcessFlowView'

const NOW = 1_796_000_000_000

const chat: ProcessFlowAgent = {
  paneKey: 'tab-1:leaf-1',
  needsYou: false,
  agentLabel: 'Claude Code',
  workspace: 'custom',
  host: null,
  model: 'claude-opus-5-5',
  thinksOn: 'cloud',
  prompt: 'Review the diff with the local team',
  toolName: 'mcp__hermes-team__ask_bot',
  toolInput: '{"bot":"deep","task":"Code review job. Read-only"}',
  stateStartedAt: NOW - 31 * 60_000,
  subagents: 0
}

const remote: ProcessFlowAgent = {
  paneKey: 'tab-2:leaf-1',
  needsYou: true,
  agentLabel: 'Codex',
  workspace: 'reelvault',
  host: { id: 'ssh:mac', label: 'mac' },
  model: 'gpt-5.5',
  thinksOn: 'cloud',
  prompt: 'Rebuild the server',
  interactivePrompt: 'Run cargo build --release?',
  stateStartedAt: NOW - 2 * 60_000,
  subagents: 0
}

const run = (profile: string, minutes: number, tokens: number): LocalTeamSessionRow => ({
  profile,
  id: `local-${profile}-61553a8422e0`,
  source: 'oneshot',
  model: 'current',
  startedAt: (NOW - minutes * 60_000) / 1000,
  endedAt: null,
  inputTokens: tokens,
  outputTokens: Math.round(tokens / 90),
  toolCalls: 23,
  title: null,
  briefChars: 0,
  answerChars: 0
})

const flows = (agents: ProcessFlowAgent[], runs: LocalTeamSessionRow[]) =>
  buildProcessFlows({
    agents,
    runs,
    now: NOW,
    labels: { here: 'Local Windows', cloud: 'Cloud', models: 'Local models' },
    t: translate
  })

const frame = (children: React.ReactNode): React.JSX.Element => (
  <div className="w-80 bg-sidebar p-3">{children}</div>
)

export const chatWaitingOnBot = defineFixture({
  width: 340,
  render: () => frame(<ProcessFlowView flows={flows([chat], [run('deep', 12, 640_000)])} />)
})

export const stuckBotAndRemoteQuestion = defineFixture({
  width: 340,
  render: () =>
    frame(
      <ProcessFlowView
        flows={flows([chat, remote], [run('deep', 31, 2_483_947), run('general', 3, 41_000)])}
      />
    )
})
