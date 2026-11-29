import { fetch as expoFetch } from 'expo/fetch'
import * as z from 'zod'

// Talks to an OpenAI-compatible server (LM Studio and similar) straight from the phone: no paired computer involved.

export type LocalChatRole = 'system' | 'user' | 'assistant'

export type LocalChatMessage = { readonly role: LocalChatRole; readonly content: string }

/** Thinking models (LM Studio's reasoning_content) stream their thoughts apart from the answer. */
export type LocalChatDelta = { readonly kind: 'content' | 'reasoning'; readonly text: string }

export class LocalChatServerError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LocalChatServerError'
  }
}

export function localChatEndpoint(baseUrl: string, path: string): string {
  return `${baseUrl.trim().replace(/\/+$/, '')}/${path}`
}

const errorSchema = z.union([z.string(), z.object({ message: z.string().optional() })])

const streamChunkSchema = z.object({
  error: errorSchema.optional(),
  choices: z
    .array(
      z.object({
        delta: z
          .object({
            content: z.string().nullish(),
            reasoning_content: z.string().nullish(),
            reasoning: z.string().nullish()
          })
          .optional()
      })
    )
    .optional()
})

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function errorText(error: z.infer<typeof errorSchema> | undefined): string | null {
  const message = typeof error === 'string' ? error : error?.message
  return message ? message : null
}

function chunkDeltas(data: string): LocalChatDelta[] {
  const parsed = streamChunkSchema.safeParse(parseJson(data))
  // A keep-alive or vendor event that isn't a chunk carries no text.
  if (!parsed.success) {
    return []
  }
  const chunk = parsed.data
  if (chunk.error !== undefined) {
    throw new LocalChatServerError(errorText(chunk.error) ?? 'The server failed')
  }
  const delta = chunk.choices?.[0]?.delta
  const deltas: LocalChatDelta[] = []
  const reasoning = delta?.reasoning_content ?? delta?.reasoning
  if (typeof reasoning === 'string' && reasoning) {
    deltas.push({ kind: 'reasoning', text: reasoning })
  }
  if (typeof delta?.content === 'string' && delta.content) {
    deltas.push({ kind: 'content', text: delta.content })
  }
  return deltas
}

/** Splits a server-sent-event stream into deltas; a line may arrive split across network chunks. */
export class LocalChatSseDecoder {
  private pending = ''
  private done = false

  push(text: string): LocalChatDelta[] {
    this.pending += text
    const lines = this.pending.split(/\r?\n/)
    this.pending = lines.pop() ?? ''
    return lines.flatMap((line) => this.line(line))
  }

  finish(): LocalChatDelta[] {
    const rest = this.pending
    this.pending = ''
    return this.line(rest)
  }

  private line(line: string): LocalChatDelta[] {
    if (this.done || !line.startsWith('data:')) {
      return []
    }
    const data = line.slice(5).trim()
    if (data === '[DONE]') {
      this.done = true
      return []
    }
    return data ? chunkDeltas(data) : []
  }
}

async function failureMessage(response: {
  status: number
  text: () => Promise<string>
}): Promise<string> {
  const body = await response.text().catch(() => '')
  const parsed = z.object({ error: errorSchema }).safeParse(parseJson(body))
  return (
    (parsed.success ? errorText(parsed.data.error) : null) ??
    `${response.status} ${body}`.trim().slice(0, 300)
  )
}

export async function streamLocalChat(args: {
  baseUrl: string
  model: string
  messages: readonly LocalChatMessage[]
  signal: AbortSignal
  onDelta: (delta: LocalChatDelta) => void
}): Promise<void> {
  const response = await expoFetch(localChatEndpoint(args.baseUrl, 'chat/completions'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify({ model: args.model, messages: args.messages, stream: true }),
    signal: args.signal
  })
  if (!response.ok) {
    throw new LocalChatServerError(await failureMessage(response))
  }
  const decoder = new LocalChatSseDecoder()
  const reader = response.body?.getReader()
  if (!reader) {
    decoder.push(await response.text()).forEach(args.onDelta)
  } else {
    const text = new TextDecoder()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      decoder.push(text.decode(value, { stream: true })).forEach(args.onDelta)
    }
  }
  decoder.finish().forEach(args.onDelta)
}

const modelsSchema = z.object({
  data: z.array(z.object({ id: z.string(), loaded_model: z.string().optional() }))
})

export type LocalChatModel = { readonly id: string; readonly loaded: string | null }

/** The server's models; LM Studio's proxy names the loaded one under its `current` alias. */
export async function listLocalChatModels(baseUrl: string): Promise<LocalChatModel[]> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await expoFetch(localChatEndpoint(baseUrl, 'models'), {
      signal: controller.signal
    })
    if (!response.ok) {
      throw new LocalChatServerError(await failureMessage(response))
    }
    const body = modelsSchema.parse(await response.json())
    return body.data.map((model) => ({ id: model.id, loaded: model.loaded_model ?? null }))
  } finally {
    clearTimeout(timer)
  }
}
