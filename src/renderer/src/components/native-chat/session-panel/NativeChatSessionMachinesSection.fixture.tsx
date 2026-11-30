import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { ProcessMapResult } from '../../../../../shared/process-map/process-map-types'
import { NativeChatSessionMachinesSection } from './NativeChatSessionMachinesSection'

const MAP: ProcessMapResult = {
  configPath: 'C:\\Users\\me\\.orca\\process-map.json',
  configured: true,
  checkedAt: 1,
  terminals: [],
  machines: [
    {
      id: 'mac',
      label: 'Mac Studio',
      sshNames: ['mac', '192.168.1.240'],
      reachable: true,
      modelServer: { loadedModel: 'qwen3.8-27b-uncensored' },
      items: [
        { kind: 'service', id: 'ai.hermes.gateway', label: 'Hermes gateway', state: 'up' },
        { kind: 'service', id: 'ai.reelvault.serve', label: 'ReelVault server', state: 'up' }
      ]
    },
    {
      id: 'pve',
      label: 'Proxmox',
      sshNames: ['pve'],
      reachable: true,
      modelServer: null,
      items: [
        { kind: 'vm', id: '299', label: 'minecraft', state: 'up' },
        { kind: 'vm', id: '300', label: 'test', state: 'down' },
        { kind: 'container', id: '250', label: 'reelvault-relay', state: 'up' }
      ]
    },
    {
      id: 'nas',
      label: 'NAS',
      sshNames: ['nas'],
      reachable: false,
      modelServer: null,
      items: [],
      error: 'ssh: connect to host nas port 22: Connection timed out'
    }
  ]
}

const frame = (): React.JSX.Element => (
  <div className="w-80 bg-sidebar">
    <NativeChatSessionMachinesSection />
  </div>
)

export const machines = defineFixture({
  width: 340,
  setup: () => {
    Reflect.set(window.api, 'processMap', { get: async () => MAP })
  },
  render: frame
})

export const notConfigured = defineFixture({
  width: 340,
  setup: () => {
    Reflect.set(window.api, 'processMap', {
      get: async () => ({ ...MAP, configured: false, machines: [] })
    })
  },
  render: frame
})
