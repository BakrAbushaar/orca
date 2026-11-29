import { describe, expect, it } from 'vitest'
import { hermesMcpServersOf, sshHostsOf } from './hermes-connectors'

describe('hermesMcpServersOf', () => {
  it('lists command and URL servers, with the SSH host a command server runs on', () => {
    expect(
      hermesMcpServersOf({
        mcp_servers: {
          playwright: { command: 'npx', args: ['-y', '@playwright/mcp', '--headless'] },
          reelvault: {
            command: 'ssh',
            args: ['-o', 'BatchMode=yes', 'mac', '/Users/me/reelvault', 'mcp']
          },
          graphify: { url: 'https://api.example.com/mcp', enabled: false },
          broken: 'nope'
        }
      })
    ).toEqual([
      {
        name: 'playwright',
        transport: 'command',
        detail: 'npx -y @playwright/mcp --headless',
        enabled: true
      },
      {
        name: 'reelvault',
        transport: 'command',
        detail: 'ssh -o BatchMode=yes mac /Users/me/reelvault mcp',
        enabled: true,
        viaSsh: 'mac'
      },
      {
        name: 'graphify',
        transport: 'http',
        detail: 'https://api.example.com/mcp',
        enabled: false
      }
    ])
    expect(hermesMcpServersOf({})).toEqual([])
  })
})

describe('sshHostsOf', () => {
  it('reads aliases with their HostName and User, skipping wildcards and Match blocks', () => {
    const config = [
      'Host *',
      '  ServerAliveInterval 30',
      'Host pve',
      '    HostName 192.168.1.196',
      '    User root',
      '# a comment',
      'Host mac mac-studio',
      '    HostName=192.168.1.240',
      'Match host foo',
      '    User nobody'
    ].join('\n')
    expect(sshHostsOf(config)).toEqual([
      { alias: 'pve', hostName: '192.168.1.196', user: 'root' },
      { alias: 'mac', hostName: '192.168.1.240' },
      { alias: 'mac-studio', hostName: '192.168.1.240' }
    ])
  })
})
