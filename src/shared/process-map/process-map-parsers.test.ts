import { describe, expect, it } from 'vitest'
import {
  parseLaunchctlList,
  parseProxmoxLists,
  parseSshCommandLine,
  parseSystemctlIsActive
} from './process-map-parsers'

describe('parseSshCommandLine', () => {
  it('finds the destination past options, with user and remote command', () => {
    expect(parseSshCommandLine('ssh mac')).toEqual({ host: 'mac', user: null, remoteCommand: null })
    expect(
      parseSshCommandLine(
        '"C:\\Windows\\System32\\OpenSSH\\ssh.exe" -o BatchMode=yes -p 2222 -tt bakra@192.168.1.151 htop -d 5'
      )
    ).toEqual({ host: '192.168.1.151', user: 'bakra', remoteCommand: 'htop -d 5' })
    expect(parseSshCommandLine('ssh -l root -i ~/.ssh/key ssh://pve:22')).toEqual({
      host: 'pve',
      user: 'root',
      remoteCommand: null
    })
    expect(parseSshCommandLine('ssh -p22 [fe80::1]')).toEqual({
      host: 'fe80::1',
      user: null,
      remoteCommand: null
    })
  })

  it('reads option clusters the way getopt does', () => {
    expect(parseSshCommandLine('ssh -vp 2222 mac')).toEqual({
      host: 'mac',
      user: null,
      remoteCommand: null
    })
    expect(parseSshCommandLine('ssh -tlroot pve uptime')).toEqual({
      host: 'pve',
      user: 'root',
      remoteCommand: 'uptime'
    })
  })

  it('rejects other programs and option-only lines', () => {
    expect(parseSshCommandLine('scp file mac:')).toBeNull()
    expect(parseSshCommandLine('ssh -V')).toBeNull()
  })
})

describe('machine check parsers', () => {
  it('reads Proxmox VMs and containers, including an empty Lock column', () => {
    const qm = [
      '      VMID NAME                 STATUS     MEM(MB)    BOOTDISK(GB) PID',
      '       299 minecraft            running    8192              64.00 4411',
      '       300 it490-app            stopped    4096              32.00 0'
    ].join('\n')
    const pct = [
      'VMID       Status     Lock         Name',
      '218        running                 reelvault-relay'
    ].join('\n')
    expect(
      parseProxmoxLists(qm, pct).map(({ kind, id, label, state }) => [kind, id, label, state])
    ).toEqual([
      ['vm', '299', 'minecraft', 'up'],
      ['vm', '300', 'it490-app', 'down'],
      ['container', '218', 'reelvault-relay', 'up']
    ])
  })

  it('reads launchctl and systemctl states', () => {
    const launchctl = parseLaunchctlList(
      'PID\tStatus\tLabel\n812\t0\tai.reelvault.serve\n-\t78\tcom.example.idle\n'
    )
    expect(launchctl.get('ai.reelvault.serve')).toEqual({ pid: 812, status: 0 })
    expect(launchctl.get('com.example.idle')).toEqual({ pid: null, status: 78 })
    expect([...parseSystemctlIsActive('active\ninactive\n', ['a', 'b', 'c'])]).toEqual([
      ['a', 'active'],
      ['b', 'inactive'],
      ['c', 'unknown']
    ])
  })
})
