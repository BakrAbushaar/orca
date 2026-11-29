import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { AgentSessionMcpServer } from '../../../../../shared/agent-session/options/protocol/agent-session-mcp'
import type { GitStatusEntry } from '../../../../../shared/git/status/git-status-types'
import { summarizeContextUsage } from '../../../../../shared/native-chat/native-chat-context-usage-summary'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import { publishNativeChatSessionPanelEntry } from './native-chat-session-panel-registry'
import { NativeChatSessionPanel } from './NativeChatSessionPanel'

const repo: Repo = {
  id: 'orca',
  path: '/Users/me/src/orca',
  displayName: 'orca',
  badgeColor: '',
  addedAt: 1,
  executionHostId: 'ssh:mac'
}

const worktree: Worktree = {
  id: 'orca::/Users/me/src/orca/workspaces/session-side-panel',
  repoId: repo.id,
  hostId: 'ssh:mac',
  path: '/Users/me/src/orca/workspaces/session-side-panel',
  displayName: 'session-side-panel',
  branch: 'refs/heads/session-side-panel',
  head: 'abc123',
  isBare: false,
  isMainWorktree: false,
  comment: '',
  linkedIssue: null,
  linkedPR: null,
  linkedLinearIssue: null,
  isArchived: false,
  isUnread: false,
  isPinned: false,
  sortOrder: 0,
  lastActivityAt: 1
}

function server(
  name: string,
  status: AgentSessionMcpServer['status'],
  fields: Partial<AgentSessionMcpServer> = {}
): AgentSessionMcpServer {
  return {
    name,
    status,
    source: null,
    toolCount: null,
    error: null,
    canSignIn: false,
    canReconnect: false,
    canToggle: true,
    ...fields
  }
}

const SERVERS: AgentSessionMcpServer[] = [
  server('github', 'connected', { source: 'user', toolCount: 41 }),
  server('postgres', 'failed', { source: 'project', error: 'connection refused' }),
  server('claude.ai Gmail', 'needs-auth', { source: 'claudeai', canSignIn: true })
]

const CHANGES: GitStatusEntry[] = [
  { path: 'src/panel.tsx', status: 'added', area: 'untracked', added: 96 },
  { path: 'src/registry.ts', status: 'added', area: 'untracked', added: 102 },
  { path: 'src/route.ts', status: 'modified', area: 'unstaged', added: 2, removed: 1 }
]

const usage = summarizeContextUsage({
  usedTokens: 84_200,
  windowTokens: 200_000,
  percentage: 42,
  estimated: false,
  categories: [
    { name: 'System prompt', tokens: 3_100 },
    { name: 'System tools', tokens: 11_900 },
    { name: 'MCP tools', tokens: 9_400 },
    { name: 'Messages', tokens: 59_800 }
  ]
})

const mcpPanel = {
  isOpen: false,
  opens: 0,
  open: () => {},
  close: () => {},
  agent: 'claude',
  agentLabel: 'Claude Code'
}

function answerMcp(): void {
  const call = window.api.runtime.call
  Reflect.set(window.api, 'runtime', {
    ...window.api.runtime,
    call: async (args: Parameters<typeof call>[0]) =>
      args.method === 'agentSession.mcp'
        ? { ok: true, result: { status: 'ok', servers: SERVERS } }
        : call(args)
  })
}

const panelFrame = (): React.JSX.Element => (
  <div className="flex h-[680px] w-80 flex-col border-l border-border bg-sidebar">
    <NativeChatSessionPanel />
  </div>
)

export const followsChat = defineFixture({
  width: 340,
  store: {
    repos: [repo],
    worktreesByRepo: { [repo.id]: [worktree] },
    sshTargetLabels: new Map([['mac', 'mac']]),
    activeWorktreeId: worktree.id,
    gitStatusByWorktree: { [worktree.id]: CHANGES }
  },
  setup: () => {
    answerMcp()
    publishNativeChatSessionPanelEntry('fixture-pane', {
      source: {
        sessionId: 'session-1',
        target: { kind: 'local' },
        worktreeId: worktree.id,
        mcpPanel
      },
      contextUsage: usage
    })
  },
  render: panelFrame
})

export const noChat = defineFixture({
  width: 340,
  setup: () => publishNativeChatSessionPanelEntry('fixture-pane', null),
  render: panelFrame
})
