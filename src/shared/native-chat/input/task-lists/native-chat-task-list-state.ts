import { normalizeNativeChatTaskList, type NativeChatTaskList } from './native-chat-task-list'
import type { NativeChatMessage, NativeChatToolCallBlock } from '../../native-chat-types'
import { pairToolBlocks } from '../../tools/native-chat-tool-pairs'
import {
  foldTaskToolCalls,
  isTaskToolCall,
  parseChecklistPlan,
  type TaskToolCall
} from './native-chat-task-list-sources'

type MessageTasks = { snapshot: NativeChatTaskList | null; taskCalls: TaskToolCall[] }

const messageTaskCache = new WeakMap<NativeChatMessage, MessageTasks>()
// Folding copies messages but keeps their blocks, so the list keeps its identity until the plan changes.
const callSnapshots = new WeakMap<NativeChatToolCallBlock, NativeChatTaskList | null>()

function callSnapshot(call: NativeChatToolCallBlock): NativeChatTaskList | null {
  if (!callSnapshots.has(call)) {
    callSnapshots.set(call, normalizeNativeChatTaskList(call.name, call.input))
  }
  return callSnapshots.get(call) ?? null
}

/** A message's last whole-list snapshot (TodoWrite, update_plan, an ACP plan) and its task-tool edits (Claude's task tools, Hermes' todo). */
function messageTasks(message: NativeChatMessage): MessageTasks {
  const cached = messageTaskCache.get(message)
  if (cached) {
    return cached
  }
  let snapshot: NativeChatTaskList | null = null
  const taskCalls: TaskToolCall[] = []
  if (message.role === 'assistant') {
    for (const { call, result } of pairToolBlocks(message.blocks)) {
      if (!call || call.state === 'failed' || result?.isError) {
        continue
      }
      if (isTaskToolCall(call.name, call.input)) {
        taskCalls.push({ name: call.name, input: call.input, output: result?.output })
        continue
      }
      snapshot = callSnapshot(call) ?? snapshot
    }
  }
  for (const block of message.blocks) {
    if (block.type === 'text' && block.presentation === 'plan-document') {
      snapshot = parseChecklistPlan(block.text) ?? snapshot
    }
  }
  const tasks = { snapshot, taskCalls }
  messageTaskCache.set(message, tasks)
  return tasks
}

/**
 * The plan docked above the composer: the latest accepted snapshot, gone once it is emptied. When
 * Claude's task tools or Hermes' todo edited the plan after that snapshot, their running fold is
 * the plan instead.
 */
export function nativeChatDockedTaskList(
  messages: readonly NativeChatMessage[]
): NativeChatTaskList | null {
  let snapshotIndex = -1
  let snapshot: NativeChatTaskList | null = null
  let lastTaskEdit = -1
  for (let index = messages.length - 1; index >= 0; index--) {
    const tasks = messageTasks(messages[index]!)
    if (lastTaskEdit === -1 && tasks.taskCalls.length > 0) {
      lastTaskEdit = index
    }
    if (tasks.snapshot) {
      snapshotIndex = index
      snapshot = tasks.snapshot
      break
    }
  }
  if (lastTaskEdit > snapshotIndex) {
    return foldTaskToolCalls(messages.flatMap((message) => messageTasks(message).taskCalls))
  }
  return snapshot && snapshot.tasks.length > 0 ? snapshot : null
}
