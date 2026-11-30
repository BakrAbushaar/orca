import { runProcess } from '@orca/process-host'
import { getProvider } from '../ipc/pty/provider/registry'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import { readWindowsProcessTable } from '../windows/windows-process-table'
import {
  parseSshCommandLine,
  programName,
  splitCommandLine
} from '../../shared/process-map/process-map-parsers'
import type { ProcessMapTerminal } from '../../shared/process-map/process-map-types'

type ProcessRow = { pid: number; ppid: number; name: string; command: string }

const LIST_DEADLINE_MS = 3_000
// Console hosts sit under every Windows shell; they are plumbing, not the program running.
const PLUMBING = new Set(['conhost', 'openconsole'])

async function readProcessRows(): Promise<ProcessRow[]> {
  if (process.platform === 'win32') {
    const rows = await readWindowsProcessTable()
    return rows.map((row) => ({
      pid: row.pid,
      ppid: row.ppid,
      name: programName(row.name),
      command: row.command || row.name
    }))
  }
  const result = await runProcess({
    program: 'ps',
    args: ['-axww', '-o', 'pid=,ppid=,args='],
    env: { ...process.env, LC_ALL: 'C' },
    timeoutMs: 3_000,
    maxOutputBytes: 4 * 1024 * 1024
  })
  const rows: ProcessRow[] = []
  for (const line of result.stdout.split('\n')) {
    const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line)
    if (match) {
      const command = match[3]!.trim()
      rows.push({
        pid: Number(match[1]),
        ppid: Number(match[2]),
        name: programName(splitCommandLine(command)[0] ?? ''),
        command
      })
    }
  }
  return rows
}

/** The program a terminal is running: an `ssh` anywhere under the shell wins, else the deepest one. */
function foregroundOf(
  rootPid: number,
  childrenOf: Map<number, ProcessRow[]>,
  byPid: Map<number, ProcessRow>
): ProcessRow | null {
  let deepest: { row: ProcessRow; depth: number } | null = null
  let ssh: ProcessRow | null = null
  const queue: { pid: number; depth: number }[] = [{ pid: rootPid, depth: 0 }]
  const seen = new Set<number>()
  while (queue.length > 0) {
    const { pid, depth } = queue.shift()!
    if (seen.has(pid)) {
      continue
    }
    seen.add(pid)
    for (const child of childrenOf.get(pid) ?? []) {
      if (PLUMBING.has(child.name)) {
        continue
      }
      if (child.name === 'ssh' && !ssh) {
        ssh = child
      }
      if (!deepest || depth + 1 >= deepest.depth) {
        deepest = { row: child, depth: depth + 1 }
      }
      queue.push({ pid: child.pid, depth: depth + 1 })
    }
  }
  return ssh ?? deepest?.row ?? byPid.get(rootPid) ?? null
}

/** This computer's terminals and what runs in each; remote hosts' terminals are not inspected. */
export async function readProcessMapTerminals(): Promise<ProcessMapTerminal[]> {
  const sessions = await getProvider(LOCAL_EXECUTION_HOST_ID)
    .listProcesses({ deadlineMs: LIST_DEADLINE_MS })
    .catch(() => [])
  const withRoots = sessions.filter((session) => (session.rootProcessId ?? 0) > 0)
  if (withRoots.length === 0) {
    return []
  }
  const rows = await readProcessRows().catch((): ProcessRow[] => [])
  const byPid = new Map(rows.map((row) => [row.pid, row]))
  const childrenOf = new Map<number, ProcessRow[]>()
  for (const row of rows) {
    const siblings = childrenOf.get(row.ppid)
    if (siblings) {
      siblings.push(row)
    } else {
      childrenOf.set(row.ppid, [row])
    }
  }
  return withRoots.flatMap((session) => {
    const running = foregroundOf(session.rootProcessId!, childrenOf, byPid)
    if (!running) {
      return []
    }
    const ssh = running.name === 'ssh' ? parseSshCommandLine(running.command) : null
    return [
      {
        sessionId: session.id,
        ...(session.paneKey ? { paneKey: session.paneKey } : {}),
        ...(session.worktreeId ? { worktreeId: session.worktreeId } : {}),
        title: session.title,
        cwd: session.cwd,
        program: running.name,
        command: running.command.slice(0, 400),
        sshTarget: ssh?.host ?? null,
        sshUser: ssh?.user ?? null,
        sshRemoteCommand: ssh?.remoteCommand ?? null
      }
    ]
  })
}
