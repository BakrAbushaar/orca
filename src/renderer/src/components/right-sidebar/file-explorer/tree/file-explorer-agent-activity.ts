import { useMemo } from 'react'
import type { AgentJournalRenderItem } from '../../../../../../shared/agent-session/journal/agent-session-journal-types'
import { nativeChatToolCategory } from '../../../../../../shared/native-chat/tools/native-chat-tool-icon'
import { toolFilePath } from '../../../../../../shared/native-chat/tools/native-chat-tool-summary'
import { latestTurnCalls } from '../../../native-chat/session-panel/process-flow/process-flow-turn-steps'
import { useNativeChatToolCalls } from '../../../native-chat/session-panel/native-chat-session-tool-calls'
import { useSessionPanelFocus } from '../../../native-chat/session-panel/use-session-panel-focus'

export type FileExplorerAgentActivity = { kind: 'read' | 'write'; running: boolean }

const NONE: ReadonlyMap<string, FileExplorerAgentActivity> = new Map()

/** One spelling per path: forward slashes, no trailing slash, and drive paths case-folded. */
export function activityPathKey(path: string): string {
  const slashed = path.replace(/\\/g, '/').replace(/\/+$/, '')
  return /^[a-z]:\//i.test(slashed) ? slashed.toLowerCase() : slashed
}

function isAbsolute(path: string): boolean {
  return path.startsWith('/') || /^[a-z]:[\\/]/i.test(path) || path.startsWith('\\\\')
}

/**
 * Files the agent's latest turn read or changed, plus every folder above them up to the root,
 * so a collapsed folder still shows where it works. A change outranks a read.
 */
export function fileExplorerAgentActivity(
  items: readonly AgentJournalRenderItem[],
  worktreePath: string
): ReadonlyMap<string, FileExplorerAgentActivity> {
  const root = activityPathKey(worktreePath)
  const activity = new Map<string, FileExplorerAgentActivity>()
  const mark = (key: string, next: FileExplorerAgentActivity): void => {
    const known = activity.get(key)
    activity.set(key, {
      kind: known?.kind === 'write' || next.kind === 'write' ? 'write' : 'read',
      running: Boolean(known?.running) || next.running
    })
  }
  for (const call of latestTurnCalls(items)) {
    const category = nativeChatToolCategory(call.body.name, call.body.mcpIdentity, call.body.input)
    if (category !== 'read' && category !== 'fileChange') {
      continue
    }
    const path = toolFilePath(call.body.input)
    if (!path) {
      continue
    }
    let key = activityPathKey(isAbsolute(path) ? path : `${root}/${path}`)
    if (key !== root && !key.startsWith(`${root}/`)) {
      continue
    }
    const next: FileExplorerAgentActivity = {
      kind: category === 'fileChange' ? 'write' : 'read',
      running: call.body.state === 'running'
    }
    while (key.length > root.length) {
      mark(key, next)
      key = key.slice(0, key.lastIndexOf('/'))
    }
  }
  return activity
}

/** What the focused chat (else the workspace's latest) is reading and changing in this workspace. */
export function useFileExplorerAgentActivity(
  worktreeId: string | null,
  worktreePath: string | null
): ReadonlyMap<string, FileExplorerAgentActivity> {
  const { entry } = useSessionPanelFocus()
  const sameWorkspace = !!entry && entry.source.worktreeId === worktreeId
  const calls = useNativeChatToolCalls(sameWorkspace ? entry.source.sessionId : '')
  return useMemo(
    () => (sameWorkspace && worktreePath ? fileExplorerAgentActivity(calls, worktreePath) : NONE),
    [calls, sameWorkspace, worktreePath]
  )
}
