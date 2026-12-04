import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { translate } from '@/i18n/i18n'
import type { LocalTeamSessionRow } from '../../../../../../shared/local-team-usage/local-team-usage-types'
import { buildProcessFlows } from './process-flow-model'
import type { ProcessMapMachine } from '../../../../../../shared/process-map/process-map-types'
import type { ProcessFlowAgent, ProcessFlowTerminal } from './process-flow-types'
import type { AgentJournalRenderItem } from '../../../../../../shared/agent-session/journal/agent-session-journal-types'
import { ProcessFlowOffCard, ProcessFlowView } from './ProcessFlowView'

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
  subagents: 0,
  working: true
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
  subagents: 0,
  working: true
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
  <div className="w-96 bg-sidebar p-3">{children}</div>
)

export const chatWaitingOnBot = defineFixture({
  width: 400,
  render: () => frame(<ProcessFlowView flows={flows([chat], [run('deep', 12, 640_000)])} />)
})

// The card's Chart switch turned off: heading and switches only, no chart behind it.
export const switchedOff = defineFixture({
  width: 400,
  render: () => frame(<ProcessFlowOffCard />)
})

const MAC: ProcessMapMachine = {
  id: 'mac',
  label: 'Mac Studio',
  sshNames: ['mac', '192.168.1.240'],
  reachable: true,
  modelServer: { loadedModel: 'qwen3.8-27b-uncensored' },
  items: []
}

const sshTerminal: ProcessFlowTerminal = {
  sessionId: 'pty-3',
  paneKey: 'tab-3:leaf-1',
  workspace: 'LocalAI',
  title: 'pwsh',
  cwd: 'C:\\Users\\me\\LocalAI',
  program: 'ssh',
  command: 'ssh mac htop -d 5',
  sshTarget: 'mac',
  sshUser: null,
  sshRemoteCommand: 'htop -d 5'
}

const devServer: ProcessFlowTerminal = {
  sessionId: 'pty-4',
  workspace: 'orca',
  title: 'pwsh',
  cwd: 'C:\\src\\orca',
  program: 'node',
  command: 'node node_modules/vite/bin/vite.js --port 5173',
  sshTarget: null,
  sshUser: null,
  sshRemoteCommand: null
}

export const terminalsAndMachines = defineFixture({
  width: 400,
  render: () =>
    frame(
      <ProcessFlowView
        flows={buildProcessFlows({
          agents: [],
          runs: [run('general', 3, 41_000)],
          terminals: [sshTerminal, devServer],
          machines: [MAC],
          now: NOW,
          labels: { here: 'Local Windows', cloud: 'Cloud', models: 'Local models' },
          t: translate
        })}
      />
    )
})

export const sshSession = defineFixture({
  width: 400,
  render: () =>
    frame(
      <ProcessFlowView
        flows={buildProcessFlows({
          agents: [],
          runs: [],
          terminals: [sshTerminal],
          machines: [MAC],
          now: NOW,
          labels: { here: 'Local Windows', cloud: 'Cloud', models: 'Local models' },
          t: translate
        })}
      />
    )
})

const call = (
  id: string,
  name: string,
  input: unknown,
  state: 'running' | 'completed' | 'failed',
  agentId?: string
): AgentJournalRenderItem => ({
  itemId: id,
  revision: 1,
  sequence: Number(id.slice(1)),
  observedAt: NOW,
  turnScope: { kind: 'turn', turnItemId: 'turn-7' },
  ...(agentId ? { agentId } : {}),
  body: { kind: 'tool-call', name, input, state, durationMs: state === 'running' ? undefined : 900 }
})

export const turnWithSubagent = defineFixture({
  width: 400,
  render: () =>
    frame(
      <ProcessFlowView
        flows={flows(
          [
            {
              ...chat,
              toolName: undefined,
              toolInput: undefined,
              subagents: 1,
              turnCalls: [
                call('c1', 'Grep', { pattern: 'focusedPaneKey' }, 'completed'),
                call('c2', 'Read', { file_path: 'C:/src/NativeChatSessionPanel.tsx' }, 'completed'),
                call(
                  'c3',
                  'Task',
                  { subagent_type: 'Explore', description: 'find focus' },
                  'running'
                ),
                call('c4', 'Grep', { pattern: 'chatPaneKey' }, 'completed', 'agent-1'),
                call(
                  'c5',
                  'Read',
                  { file_path: 'C:/src/chat-pane-address.ts' },
                  'running',
                  'agent-1'
                )
              ]
            }
          ],
          []
        )}
      />
    )
})

export const stuckBotAndRemoteQuestion = defineFixture({
  width: 400,
  render: () =>
    frame(
      <ProcessFlowView
        flows={flows([chat, remote], [run('deep', 31, 2_483_947), run('general', 3, 41_000)])}
      />
    )
})
