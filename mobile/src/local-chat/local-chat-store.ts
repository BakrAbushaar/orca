import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'
import * as z from 'zod'
import { createNonSecureContextUuid } from '../../../src/shared/identifiers/non-secure-context-uuid'

// Chats with the local model live only on this phone; no computer stores or relays them.

const STORE_KEY = 'orca:localChat:conversations'
const MAX_CONVERSATIONS = 100
const SAVE_DELAY_MS = 600

const turnSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  reasoning: z.string().optional(),
  error: z.string().optional(),
  empty: z.boolean().optional(),
  pending: z.boolean().optional()
})

const conversationSchema = z.object({
  id: z.string(),
  title: z.string(),
  model: z.string(),
  updatedAt: z.number(),
  turns: z.array(turnSchema)
})

export type LocalChatTurn = z.infer<typeof turnSchema>
export type LocalChatConversation = z.infer<typeof conversationSchema>

let conversations: readonly LocalChatConversation[] = []
let loadStarted = false
let loaded = false
let saveTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

function emit(next: readonly LocalChatConversation[]): void {
  conversations = next
  listeners.forEach((listener) => listener())
  scheduleSave()
}

function scheduleSave(): void {
  // Saving before the stored chats are read would overwrite them with only the new ones.
  if (!loaded) {
    return
  }
  if (saveTimer) {
    clearTimeout(saveTimer)
  }
  // Streaming changes the last turn many times a second; write once it settles.
  saveTimer = setTimeout(() => {
    saveTimer = null
    void AsyncStorage.setItem(STORE_KEY, JSON.stringify(conversations)).catch(() => {})
  }, SAVE_DELAY_MS)
}

function ensureLoaded(): void {
  if (loadStarted) {
    return
  }
  loadStarted = true
  void AsyncStorage.getItem(STORE_KEY)
    .then((raw) => {
      const parsed = z.array(conversationSchema).safeParse(raw === null ? [] : JSON.parse(raw))
      if (!parsed.success) {
        return
      }
      // A reply cut off when the app closed is no longer streaming.
      const restored = parsed.data.map((conversation) => ({
        ...conversation,
        turns: conversation.turns.map(({ pending: _pending, ...turn }) => turn)
      }))
      // Keep any chat started before the read finished.
      const known = new Set(conversations.map((conversation) => conversation.id))
      conversations = [...conversations, ...restored.filter((c) => !known.has(c.id))]
      listeners.forEach((listener) => listener())
    })
    .catch(() => {})
    .finally(() => {
      loaded = true
      scheduleSave()
    })
}

function subscribe(listener: () => void): () => void {
  ensureLoaded()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useLocalChatConversations(): readonly LocalChatConversation[] {
  return useSyncExternalStore(subscribe, () => conversations)
}

export function useLocalChatConversation(id: string): LocalChatConversation | null {
  return useSyncExternalStore(
    subscribe,
    () => conversations.find((conversation) => conversation.id === id) ?? null
  )
}

export function readLocalChatConversation(id: string): LocalChatConversation | null {
  return conversations.find((conversation) => conversation.id === id) ?? null
}

export function createLocalChatConversation(model: string): string {
  const id = createNonSecureContextUuid()
  const conversation: LocalChatConversation = {
    id,
    title: '',
    model,
    updatedAt: Date.now(),
    turns: []
  }
  emit([conversation, ...conversations].slice(0, MAX_CONVERSATIONS))
  return id
}

function updateConversation(
  id: string,
  update: (conversation: LocalChatConversation) => LocalChatConversation
): void {
  emit(
    conversations
      .map((conversation) => (conversation.id === id ? update(conversation) : conversation))
      .sort((a, b) => b.updatedAt - a.updatedAt)
  )
}

export function appendLocalChatTurn(id: string, turn: Omit<LocalChatTurn, 'id'>): string {
  const turnId = createNonSecureContextUuid()
  updateConversation(id, (conversation) => ({
    ...conversation,
    // The first thing you asked names the chat.
    title: conversation.title || (turn.role === 'user' ? turn.content.slice(0, 80) : ''),
    updatedAt: Date.now(),
    turns: [...conversation.turns, { ...turn, id: turnId }]
  }))
  return turnId
}

export function updateLocalChatTurn(
  id: string,
  turnId: string,
  patch: Partial<LocalChatTurn>
): void {
  updateConversation(id, (conversation) => ({
    ...conversation,
    turns: conversation.turns.map((turn) => (turn.id === turnId ? { ...turn, ...patch } : turn))
  }))
}

export function removeLocalChatTurn(id: string, turnId: string): void {
  updateConversation(id, (conversation) => ({
    ...conversation,
    turns: conversation.turns.filter((turn) => turn.id !== turnId)
  }))
}

export function deleteLocalChatConversation(id: string): void {
  emit(conversations.filter((conversation) => conversation.id !== id))
}
