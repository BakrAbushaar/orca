import { describe, expect, it } from 'vitest'
import type { AgentJournalRenderItem } from '../../agent-session/journal/agent-session-journal-types'
import {
  EMPTY_CONNECTOR_ACTIVITY,
  mcpServerOfTool,
  sameConnectorActivity,
  sshHostsOfCommand,
  summarizeConnectorActivity
} from './native-chat-connector-activity'

let seq = 0
function call(
  name: string,
  input: unknown,
  observedAt: number,
  state: 'running' | 'completed' | 'failed' = 'completed'
): AgentJournalRenderItem {
  seq++
  return {
    itemId: `i${seq}`,
    revision: 1,
    sequence: seq,
    observedAt,
    body: { kind: 'tool-call', name, input, state }
  } as AgentJournalRenderItem
}

describe('sshHostsOfCommand', () => {
  it('finds the host past options, users and wrappers', () => {
    expect(sshHostsOfCommand('ssh mac ~/.lmstudio/bin/lms ps')).toEqual(['mac'])
    expect(sshHostsOfCommand('ssh -p 2222 -i key root@pve "pct status 250"')).toEqual(['pve'])
    expect(sshHostsOfCommand('ssh -o BatchMode=yes -tt minecraft-vm uptime')).toEqual([
      'minecraft-vm'
    ])
    expect(sshHostsOfCommand('cd x && sudo ssh mac ls; ssh pve ls | head')).toEqual(['mac', 'pve'])
  })

  it('reads scp and rsync targets and ignores Windows paths and other programs', () => {
    expect(sshHostsOfCommand('scp ./a.txt mac:/tmp/a.txt')).toEqual(['mac'])
    expect(sshHostsOfCommand('rsync -av bakra@192.168.1.151:/srv C:\\backup')).toEqual([
      '192.168.1.151'
    ])
    expect(sshHostsOfCommand('scp C:\\a.txt D:\\b.txt')).toEqual([])
    expect(sshHostsOfCommand('git push origin main')).toEqual([])
    expect(sshHostsOfCommand('cat ~/.ssh/config')).toEqual([])
  })
})

describe('mcpServerOfTool', () => {
  it('splits both naming styles, preferring known server names', () => {
    expect(mcpServerOfTool('mcp__reelvault__add_video')).toEqual({
      server: 'reelvault',
      tool: 'add_video'
    })
    expect(mcpServerOfTool('mcp_reelvault_search_vault', ['reelvault'])).toEqual({
      server: 'reelvault',
      tool: 'search_vault'
    })
    expect(mcpServerOfTool('mcp_hermes_team_ask_bot', ['hermes_team'])).toEqual({
      server: 'hermes_team',
      tool: 'ask_bot'
    })
    expect(mcpServerOfTool('mcp_hermes_team_list_bots', ['hermes-team'])).toEqual({
      server: 'hermes-team',
      tool: 'list_bots'
    })
    expect(mcpServerOfTool('terminal')).toBeNull()
  })
})

describe('summarizeConnectorActivity', () => {
  it('counts each server and host, newest first, with the latest call', () => {
    const activity = summarizeConnectorActivity(
      [
        call('terminal', { command: 'ssh mac ls' }, 100),
        call('mcp_reelvault_search_vault', 'q', 200),
        call('terminal', { command: 'ssh pve pct list' }, 300, 'failed'),
        call('terminal', { command: 'ssh mac uptime' }, 400, 'running'),
        call('read_file', { path: 'a' }, 500)
      ],
      ['reelvault']
    )
    expect(activity.mcp).toEqual([
      {
        name: 'reelvault',
        count: 1,
        failed: 0,
        lastAt: 200,
        last: 'search_vault',
        running: false
      }
    ])
    expect(activity.ssh.map((entry) => [entry.name, entry.count, entry.failed])).toEqual([
      ['mac', 2, 0],
      ['pve', 1, 1]
    ])
    expect(activity.ssh[0]).toMatchObject({ last: 'ssh mac uptime', running: true })
  })

  it('is the shared empty value when nothing was reached', () => {
    expect(summarizeConnectorActivity([call('terminal', { command: 'ls' }, 1)])).toBe(
      EMPTY_CONNECTOR_ACTIVITY
    )
    expect(sameConnectorActivity(EMPTY_CONNECTOR_ACTIVITY, { mcp: [], ssh: [] })).toBe(true)
  })
})
