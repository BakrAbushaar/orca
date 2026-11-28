import type { StateCreator } from 'zustand'
import type { AppState } from '../../types'
import {
  isListedRemoteServer,
  type PublicKnownRuntimeEnvironment
} from '../../../../../shared/remote-runtime/host-catalog/runtime-environments'
import type { UpdateCheckOptions } from '../../../../../shared/updater/update-status-types'
import {
  checkingRemoteServerUpdateEntry,
  inspectRemoteServerUpdate,
  runRemoteServerUpdate,
  type RemoteServerUpdateEntry
} from '../../../../../shared/remote-runtime/host-updates/remote-server-update-coordinator'
import { runRemoteServerUpdateBatch } from '@/runtime/hosts/updates/remote-server-update-batch'
import { remoteServerUpdateTransport } from './remote-server-update-transport'
import {
  createRemoteServerUpdateWriteOrder,
  remoteServersToRecheck
} from './remote-server-update-write-order'
import { pairingRevisionOf } from '../runtime-status/runtime-environment-peer-replacement'
import {
  isRemoteServerUpdateActionable,
  isRemoteServerUpdateWithdrawn
} from './remote-server-update-eligibility'

const MAX_CONCURRENT_REMOTE_SERVER_UPDATES = 2
// Results landing within this window of each other share one store write (each write copies the map).
const CHECK_PUBLISH_WINDOW_MS = 100

/** A write's right to publish: its claim in the write order and the pairing it describes. */
type WriteFence = { claim: number; pairing: number | null }
type FencedEntry = { environmentId: string; fence: WriteFence; entry: RemoteServerUpdateEntry }

function pairingsById(state: AppState): Map<string, number | null> {
  return new Map(state.runtimeEnvironments.map((env) => [env.id, pairingRevisionOf(env)]))
}

export type RemoteServerUpdatesSlice = {
  remoteServerUpdates: Map<string, RemoteServerUpdateEntry>
  remoteServerUpdateCheckOptions: UpdateCheckOptions | null
  remoteServerUpdatesChecking: boolean
  remoteServerUpdatesRunning: boolean
  remoteServerUpdateDialogOpen: boolean
  remoteServerUpdatesLastCheckedAt: number | null
  setRemoteServerUpdateDialogOpen: (open: boolean) => void
  refreshRemoteServerUpdates: (options?: UpdateCheckOptions) => Promise<void>
  startRemoteServerUpdates: (environmentIds?: readonly string[]) => Promise<void>
  /** Re-reads one server's update state, e.g. after it came back as a new runtime. */
  recheckRemoteServerUpdate: (environmentId: string) => Promise<void>
}

export const createRemoteServerUpdatesSlice: StateCreator<
  AppState,
  [],
  [],
  RemoteServerUpdatesSlice
> = (set, get, store) => {
  const writes = createRemoteServerUpdateWriteOrder()
  const mayPublish = (
    state: AppState,
    pairings: ReadonlyMap<string, number | null>,
    environmentId: string,
    fence: WriteFence
  ): boolean =>
    writes.isLatest(environmentId, fence.claim) &&
    state.remoteServerUpdates.has(environmentId) &&
    (pairings.get(environmentId) ?? null) === fence.pairing
  // Publishes each result that still holds the newest write for a still-listed, same-paired server.
  const publish = (results: readonly FencedEntry[]) =>
    set((state) => {
      const pairings = pairingsById(state)
      let next: Map<string, RemoteServerUpdateEntry> | null = null
      for (const { environmentId, fence, entry } of results) {
        if (mayPublish(state, pairings, environmentId, fence)) {
          next ??= new Map(state.remoteServerUpdates)
          next.set(environmentId, entry)
        }
      }
      return next ? { remoteServerUpdates: next } : {}
    })
  // Inspects one server and publishes under the fence; lost contact publishes only for a fresh entry.
  const checkOne = async (
    environment: PublicKnownRuntimeEnvironment,
    fence: WriteFence,
    keepOnOffline: boolean
  ): Promise<void> => {
    const clientVersion = await window.api.updater.getVersion()
    const entry = await inspectRemoteServerUpdate(
      environment,
      clientVersion,
      remoteServerUpdateTransport
    )
    if (!keepOnOffline || entry.phase !== 'offline') {
      publish([{ environmentId: environment.id, fence, entry }])
    }
  }
  // A re-pair under the same ID, or a removal and re-add, is another server: its entry starts over,
  // and a removed server's entry goes. Either claim fences the old pairing's update and checks.
  const reconcilePairings = (environments: readonly PublicKnownRuntimeEnvironment[]): void => {
    const byId = new Map(environments.map((environment) => [environment.id, environment]))
    const removed: string[] = []
    const repaired: PublicKnownRuntimeEnvironment[] = []
    for (const environmentId of get().remoteServerUpdates.keys()) {
      const environment = byId.get(environmentId)
      const recorded = writes.pairingOf(environmentId)
      if (!environment) {
        removed.push(environmentId)
      } else if (recorded != null && recorded !== pairingRevisionOf(environment)) {
        repaired.push(environment)
      }
    }
    if (removed.length === 0 && repaired.length === 0) {
      return
    }
    for (const environmentId of removed) {
      writes.claim(environmentId, null)
    }
    const fences = repaired.map((environment) => {
      const pairing = pairingRevisionOf(environment)
      return { environment, fence: { claim: writes.claim(environment.id, pairing), pairing } }
    })
    set((state) => {
      const next = new Map(state.remoteServerUpdates)
      for (const environmentId of removed) {
        next.delete(environmentId)
      }
      for (const { environment } of fences) {
        next.set(environment.id, checkingRemoteServerUpdateEntry(environment))
      }
      return { remoteServerUpdates: next }
    })
    for (const { environment, fence } of fences) {
      void checkOne(environment, fence, false)
    }
  }
  // Why: an update can land outside the update flow (Update anyway, a deferred update retried on
  // reconnect, one installed on the host); every surface reads this entry, so keep it current.
  let watching = false
  const watchRuntimeChanges = (): void => {
    if (watching) {
      return
    }
    watching = true
    store.subscribe((state, previous) => {
      if (state.runtimeEnvironments !== previous.runtimeEnvironments) {
        reconcilePairings(state.runtimeEnvironments)
      }
      if (state.runtimeStatusByEnvironmentId === previous.runtimeStatusByEnvironmentId) {
        return
      }
      for (const environmentId of remoteServersToRecheck(
        state.remoteServerUpdates,
        state.runtimeStatusByEnvironmentId,
        previous.runtimeStatusByEnvironmentId
      )) {
        void get().recheckRemoteServerUpdate(environmentId)
      }
    })
  }

  return {
    remoteServerUpdates: new Map(),
    remoteServerUpdateCheckOptions: null,
    remoteServerUpdatesChecking: false,
    remoteServerUpdatesRunning: false,
    remoteServerUpdateDialogOpen: false,
    remoteServerUpdatesLastCheckedAt: null,

    setRemoteServerUpdateDialogOpen: (open) =>
      set({
        remoteServerUpdateDialogOpen: open,
        ...(open ? {} : { remoteServerUpdateCheckOptions: null })
      }),

    refreshRemoteServerUpdates: async (options) => {
      if (get().remoteServerUpdatesChecking || get().remoteServerUpdatesRunning) {
        return
      }
      const checkOptions = options
        ? {
            includePrerelease: Boolean(options.includePrerelease),
            includePerfPrerelease: Boolean(options.includePerfPrerelease)
          }
        : undefined
      watchRuntimeChanges()
      set({
        remoteServerUpdatesChecking: true,
        ...(checkOptions ? { remoteServerUpdateCheckOptions: checkOptions } : {})
      })
      // Any write after this mark (a failure, a queued update, a newer check) outranks this refresh.
      const begun = writes.mark()
      const results: FencedEntry[] = []
      let flushScheduled = false
      const flush = (): void => {
        flushScheduled = false
        if (results.length > 0) {
          publish(results.splice(0))
        }
      }
      try {
        const listed = await window.api.runtimeEnvironments.list()
        const environments = listed.filter(isListedRemoteServer)
        get().setRuntimeEnvironments(listed)
        const previous = get().remoteServerUpdates
        const fences = new Map<string, WriteFence>()
        const initial = new Map<string, RemoteServerUpdateEntry>()
        for (const environment of environments) {
          const pairing = pairingRevisionOf(environment)
          const existing = previous.get(environment.id)
          const recorded = writes.pairingOf(environment.id)
          const sameServer = existing !== undefined && (recorded == null || recorded === pairing)
          if (sameServer && writes.writtenSince(environment.id, begun)) {
            initial.set(environment.id, { ...existing, name: environment.name })
            continue
          }
          fences.set(environment.id, { claim: writes.claim(environment.id, pairing), pairing })
          initial.set(
            environment.id,
            sameServer
              ? { ...existing, name: environment.name }
              : checkingRemoteServerUpdateEntry(environment)
          )
        }
        set({ remoteServerUpdates: initial })
        const clientVersion = await window.api.updater.getVersion()
        await Promise.allSettled(
          environments.map(async (environment) => {
            const fence = fences.get(environment.id)
            if (!fence) {
              return
            }
            const entry = await inspectRemoteServerUpdate(
              environment,
              clientVersion,
              remoteServerUpdateTransport,
              checkOptions
            )
            results.push({ environmentId: environment.id, fence, entry })
            if (!flushScheduled) {
              flushScheduled = true
              window.setTimeout(flush, CHECK_PUBLISH_WINDOW_MS)
            }
          })
        )
        flush()
        set({ remoteServerUpdatesLastCheckedAt: Date.now() })
      } finally {
        set({ remoteServerUpdatesChecking: false })
      }
    },

    startRemoteServerUpdates: async (environmentIds) => {
      if (get().remoteServerUpdatesRunning) {
        return
      }
      const selected = new Set(environmentIds ?? [])
      const state = get()
      const checkOptions = state.remoteServerUpdateCheckOptions
      const entries = [...state.remoteServerUpdates.values()].filter(
        (entry) =>
          isRemoteServerUpdateActionable(
            entry,
            state.runtimeStatusByEnvironmentId.get(entry.environmentId)
          ) &&
          (selected.size === 0 || selected.has(entry.environmentId))
      )
      if (entries.length === 0) {
        return
      }
      const pairings = pairingsById(state)
      // One claim per operation: its progress publishes only until anything else writes the entry.
      const operations = entries.map((entry) => {
        const pairing = pairings.get(entry.environmentId) ?? null
        return { entry, fence: { claim: writes.claim(entry.environmentId, pairing), pairing } }
      })
      set((current) => {
        const next = new Map(current.remoteServerUpdates)
        for (const { entry } of operations) {
          next.set(entry.environmentId, { ...entry, phase: 'queued', error: null })
        }
        return { remoteServerUpdates: next, remoteServerUpdatesRunning: true }
      })
      try {
        await runRemoteServerUpdateBatch(
          operations,
          MAX_CONCURRENT_REMOTE_SERVER_UPDATES,
          async ({ entry, fence }) => {
            const { environmentId } = entry
            const current = get()
            if (!mayPublish(current, pairingsById(current), environmentId, fence)) {
              return
            }
            // Revoked or replaced while queued: put the entry back as it was, without starting.
            if (
              isRemoteServerUpdateWithdrawn(current.runtimeStatusByEnvironmentId.get(environmentId))
            ) {
              publish([{ environmentId, fence, entry }])
              return
            }
            await runRemoteServerUpdate(
              entry,
              remoteServerUpdateTransport,
              (progress) => publish([{ environmentId, fence, entry: progress }]),
              checkOptions ? { checkOptions } : undefined
            )
          }
        )
      } finally {
        set({ remoteServerUpdatesRunning: false, remoteServerUpdatesLastCheckedAt: Date.now() })
      }
    },

    recheckRemoteServerUpdate: async (environmentId) => {
      const environment = get().runtimeEnvironments.find((entry) => entry.id === environmentId)
      if (!environment || !get().remoteServerUpdates.has(environmentId)) {
        return
      }
      const pairing = pairingRevisionOf(environment)
      // An unreachable host proves nothing new; keep the entry and retry on the next contact change.
      await checkOne(environment, { claim: writes.claim(environmentId, pairing), pairing }, true)
    }
  }
}
