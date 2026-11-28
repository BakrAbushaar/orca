// @vitest-environment happy-dom

import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { PublicKnownRuntimeEnvironment } from '../../../../../shared/remote-runtime/host-catalog/runtime-environments'
import type {
  RuntimeEnvironmentStatus,
  RuntimeHostStatusSnapshot
} from '../../../../../shared/remote-runtime/host-status/runtime-host-status'
import type { RemoteServerUpdateEntry } from '../../../../../shared/remote-runtime/host-updates/remote-server-update-coordinator'
import { useAppStore } from '@/store/index'
import { createCompatibleRuntimeStatusResponse } from '@/runtime/rpc/testing/runtime-compatibility-test-fixture'
import { hasRemoteServerUpdateActionPhase } from '@/store/slices/runtime-host-updates/remote-server-update-eligibility'
import { useRuntimeServerRowState } from '@/components/settings/runtime-environments/server-rows/runtime-server-row-state'
import { useRemoteServerUpdateActionable } from './use-remote-server-update-actionable'

const ID = 'env-test'
const SERVER: PublicKnownRuntimeEnvironment = {
  id: ID,
  name: 'example-server',
  createdAt: 1,
  updatedAt: 1,
  lastUsedAt: null,
  runtimeId: null,
  endpoints: [
    { id: 'ws', kind: 'websocket', label: 'WebSocket', endpoint: 'ws://192.0.2.50:6768' }
  ],
  preferredEndpointId: 'ws'
}
const FAILED: RemoteServerUpdateEntry = {
  environmentId: ID,
  name: SERVER.name,
  phase: 'failed',
  currentVersion: '1.2.0',
  targetVersion: '1.3.0',
  progress: null,
  runtimeId: 'runtime-old',
  liveTabCount: 0,
  liveLeafCount: 0,
  support: null,
  error: 'Download failed'
}

function hostStatus(snapshot: Partial<RuntimeHostStatusSnapshot>): RuntimeEnvironmentStatus {
  const full: RuntimeHostStatusSnapshot = {
    environmentId: ID,
    pairingRevision: 1,
    sequence: 1,
    checkedAt: 1,
    status: null,
    verification: 'verified',
    transport: 'ready',
    ...snapshot
  }
  return {
    snapshot: full,
    status: full.verification === 'verified' ? full.status : null,
    checkedAt: 1
  }
}

function publish(status: RuntimeEnvironmentStatus): void {
  act(() => {
    useAppStore.setState({ runtimeStatusByEnvironmentId: new Map([[ID, status]]) })
  })
}

afterEach(() => {
  cleanup()
  useAppStore.setState({ remoteServerUpdates: new Map(), runtimeStatusByEnvironmentId: new Map() })
})

describe('Update/Retry eligibility across surfaces', () => {
  it('stays through lost contact, goes on revocation or replacement, and returns on re-pair', () => {
    useAppStore.setState({ remoteServerUpdates: new Map([[ID, FAILED]]) })
    const verified = createCompatibleRuntimeStatusResponse('runtime-old').result
    publish(hostStatus({ status: verified }))
    const hook = renderHook(() => {
      const row = useRuntimeServerRowState(SERVER, undefined)
      const actionable = useRemoteServerUpdateActionable()
      const entry = useAppStore((state) => state.remoteServerUpdates.get(ID))
      return {
        // The row's own rule (runtime-server-row.tsx) and the dialog/header/bot/status rule.
        row: hasRemoteServerUpdateActionPhase(entry) && !row.updateWithdrawn,
        dialog: actionable(entry)
      }
    })
    expect(hook.result.current).toEqual({ row: true, dialog: true })

    publish(
      hostStatus({ status: verified, verification: 'unavailable', transport: 'disconnected' })
    )
    expect(hook.result.current).toEqual({ row: true, dialog: true })

    publish(hostStatus({ verification: 'blocked', blockedReason: 'access-revoked' }))
    expect(hook.result.current).toEqual({ row: false, dialog: false })

    publish(hostStatus({ verification: 'blocked', blockedReason: 'server-replaced' }))
    expect(hook.result.current).toEqual({ row: false, dialog: false })

    publish(hostStatus({ status: verified, pairingRevision: 2 }))
    expect(hook.result.current).toEqual({ row: true, dialog: true })
  })
})
