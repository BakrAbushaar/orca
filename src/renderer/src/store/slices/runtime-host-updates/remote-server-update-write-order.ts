import type { RemoteServerUpdateEntry } from '../../../../../shared/remote-runtime/host-updates/remote-server-update-coordinator'
import type { RuntimeEnvironmentStatus } from '../../../../../shared/remote-runtime/host-status/runtime-host-status'

/**
 * Orders writes to each server's update entry. Every write takes the next number in one shared
 * sequence; a check or update publishes only while it holds its server's newest number, so a
 * response that sampled the host before an update (or before a removal and re-add) cannot replace
 * newer state. A refresh marks the sequence before listing servers and skips any server written
 * after that mark, so a failure written while it listed is kept.
 */
export function createRemoteServerUpdateWriteOrder() {
  let sequence = 0
  const latest = new Map<string, { claim: number; pairing: number | null }>()
  return {
    /** Claims the next write for this server's pairing; earlier claims can no longer publish. */
    claim(environmentId: string, pairing: number | null): number {
      sequence += 1
      latest.set(environmentId, { claim: sequence, pairing })
      return sequence
    },
    isLatest(environmentId: string, claim: number): boolean {
      return latest.get(environmentId)?.claim === claim
    },
    /** The current point in the sequence, for writtenSince. */
    mark(): number {
      return sequence
    },
    writtenSince(environmentId: string, mark: number): boolean {
      return (latest.get(environmentId)?.claim ?? 0) > mark
    },
    /** The pairing revision the newest write was for: undefined before any write, null if unknown. */
    pairingOf(environmentId: string): number | null | undefined {
      return latest.get(environmentId)?.pairing
    }
  }
}

const UPDATE_RUNNING_PHASES: ReadonlySet<RemoteServerUpdateEntry['phase']> = new Set([
  'queued',
  'checking-update',
  'downloading',
  'restarting'
])

/** The verified runtime a host answers as now; null while unreachable, revoked or unverified. */
function verifiedRuntimeId(entry: RuntimeEnvironmentStatus | undefined): string | null {
  return entry?.status?.runtimeId ?? null
}

/**
 * Servers whose update entry this status publication makes stale: the host now answers, verified,
 * as a runtime the entry did not see. A running update owns its entry and is left alone. Only a
 * change in this publication counts, so an unchanged host is never re-checked twice.
 */
export function remoteServersToRecheck(
  entries: ReadonlyMap<string, RemoteServerUpdateEntry>,
  statuses: ReadonlyMap<string, RuntimeEnvironmentStatus>,
  previousStatuses: ReadonlyMap<string, RuntimeEnvironmentStatus>
): string[] {
  const stale: string[] = []
  for (const entry of entries.values()) {
    const runtimeId = verifiedRuntimeId(statuses.get(entry.environmentId))
    if (
      runtimeId !== null &&
      runtimeId !== verifiedRuntimeId(previousStatuses.get(entry.environmentId)) &&
      runtimeId !== entry.runtimeId &&
      !UPDATE_RUNNING_PHASES.has(entry.phase)
    ) {
      stale.push(entry.environmentId)
    }
  }
  return stale
}
