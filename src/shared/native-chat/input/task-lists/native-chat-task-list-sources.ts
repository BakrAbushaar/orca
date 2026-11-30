import type {
  NativeChatTask,
  NativeChatTaskList,
  NativeChatTaskStatus
} from './native-chat-task-list'

const CHECKLIST_LINE = /^- \[( |x|~)\] (.+)$/

/**
 * An ACP plan update as Orca stores it (`- [x]` done, `- [~]` running, `- [ ]` pending), which is how
 * Hermes and other ACP agents report their todo list. Prose plan documents are not checklists.
 */
export function parseChecklistPlan(text: string): NativeChatTaskList | null {
  const lines = text.split('\n').filter((line) => line.trim())
  if (lines.length === 0) {
    return null
  }
  const tasks: NativeChatTask[] = []
  for (const line of lines) {
    const match = CHECKLIST_LINE.exec(line.trim())
    if (!match) {
      return null
    }
    const status: NativeChatTaskStatus =
      match[1] === 'x' ? 'completed' : match[1] === '~' ? 'in_progress' : 'pending'
    tasks.push({ content: match[2]!.trim(), status })
  }
  return { tasks }
}

export type TaskToolCall = { name: string; input: unknown; output?: string }

function field(input: unknown, key: string): string | undefined {
  if (!input || typeof input !== 'object') {
    return undefined
  }
  const value = (input as Record<string, unknown>)[key]
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

export function isTaskToolName(name: string): boolean {
  return name === 'TaskCreate' || name === 'TaskUpdate'
}

/**
 * Claude Code's task tools edit one task per call, so the list is the fold of every call in
 * order. TaskCreate's result names the new id ("Task #3 created"); without it ids count up from 1.
 */
export function foldTaskToolCalls(calls: readonly TaskToolCall[]): NativeChatTaskList | null {
  const tasks = new Map<string, NativeChatTask>()
  let created = 0
  for (const call of calls) {
    if (call.name === 'TaskCreate') {
      created++
      const subject = field(call.input, 'subject')
      if (!subject) {
        continue
      }
      const id = /#(\w+)/.exec(call.output ?? '')?.[1] ?? String(created)
      const activeForm = field(call.input, 'activeForm')
      tasks.set(id, { content: subject, status: 'pending', ...(activeForm ? { activeForm } : {}) })
      continue
    }
    const id = field(call.input, 'taskId')
    const task = id ? tasks.get(id) : undefined
    if (!id || !task) {
      continue
    }
    const status = field(call.input, 'status')
    if (status === 'deleted') {
      tasks.delete(id)
      continue
    }
    const subject = field(call.input, 'subject')
    const activeForm = field(call.input, 'activeForm')
    tasks.set(id, {
      ...task,
      ...(subject ? { content: subject } : {}),
      ...(activeForm ? { activeForm } : {}),
      ...(status === 'pending' || status === 'in_progress' || status === 'completed'
        ? { status }
        : {})
    })
  }
  return tasks.size > 0 ? { tasks: [...tasks.values()] } : null
}
