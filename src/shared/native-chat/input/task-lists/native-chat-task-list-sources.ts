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

// Hermes' todo tool (`todo` before it was renamed). It is deferred behind Hermes' tool search by
// default, so the model often reaches it through the `tool_call` bridge, and Hermes' ACP adapter
// sends no plan update for either name.
const HERMES_TODO_TOOLS = new Set(['todo_list', 'todo'])
const HERMES_BRIDGE_TOOL = 'tool_call'

type HermesTodoWrite = { todos: unknown[]; merge: boolean }

function parsedJson(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value
  }
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}

function objectValue(value: unknown): Record<string, unknown> | null {
  const parsed = parsedJson(value)
  return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : null
}

function hermesTodoWrite(input: unknown): HermesTodoWrite | null {
  const value = objectValue(input)
  return value && Array.isArray(value.todos)
    ? { todos: value.todos, merge: value.merge === true }
    : null
}

/** The todo writes in one Hermes call: its own input, or each todo entry of a `tool_call` batch. */
export function hermesTodoWrites(name: string, input: unknown): HermesTodoWrite[] {
  if (HERMES_TODO_TOOLS.has(name)) {
    const write = hermesTodoWrite(input)
    return write ? [write] : []
  }
  const bridge = name === HERMES_BRIDGE_TOOL ? objectValue(input) : null
  if (!bridge) {
    return []
  }
  // The batch shape is {calls: [{name, arguments}]}; Hermes also accepts a bare {name, arguments}.
  const calls = parsedJson(bridge.calls ?? [{ name: bridge.name, arguments: bridge.arguments }])
  return (Array.isArray(calls) ? calls : [calls]).flatMap((entry) => {
    const call = objectValue(entry)
    const write =
      call && typeof call.name === 'string' && HERMES_TODO_TOOLS.has(call.name)
        ? hermesTodoWrite(call.arguments)
        : null
    return write ? [write] : []
  })
}

export function isTaskToolCall(name: string, input: unknown): boolean {
  return isTaskToolName(name) || hermesTodoWrites(name, input).length > 0
}

/** Replaces the list, or with `merge` updates items by id and appends new ones; cancelled drops out. */
function applyHermesTodoWrite(tasks: Map<string, NativeChatTask>, write: HermesTodoWrite): void {
  if (!write.merge) {
    tasks.clear()
  }
  for (const entry of write.todos) {
    // Hermes stringifies ids; a model may send a number.
    const rawId = objectValue(entry)?.id
    const id =
      typeof rawId === 'number' ? String(rawId) : (field(entry, 'id') ?? field(entry, 'content'))
    if (!id) {
      continue
    }
    const status = field(entry, 'status')
    if (status === 'cancelled') {
      tasks.delete(id)
      continue
    }
    const before = tasks.get(id)
    const content = field(entry, 'content') ?? before?.content
    if (!content) {
      continue
    }
    tasks.set(id, {
      content,
      status:
        status === 'pending' || status === 'in_progress' || status === 'completed'
          ? status
          : (before?.status ?? 'pending')
    })
  }
}

/**
 * Claude Code's task tools edit one task per call, so the list is the fold of every call in
 * order. TaskCreate's result names the new id ("Task #3 created"); without it ids count up from 1.
 * Hermes' todo writes fold in the same way.
 */
export function foldTaskToolCalls(calls: readonly TaskToolCall[]): NativeChatTaskList | null {
  const tasks = new Map<string, NativeChatTask>()
  let created = 0
  for (const call of calls) {
    const hermesWrites = hermesTodoWrites(call.name, call.input)
    if (hermesWrites.length > 0) {
      hermesWrites.forEach((write) => applyHermesTodoWrite(tasks, write))
      continue
    }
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
