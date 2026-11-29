import { useCallback, useEffect, useRef, useState } from 'react'
import { loadLocalChatSettings } from './local-chat-settings'
import {
  appendLocalChatTurn,
  readLocalChatConversation,
  removeLocalChatTurn,
  updateLocalChatTurn
} from './local-chat-store'
import { streamLocalChat, type LocalChatMessage } from './local-chat-stream'

// Redraw the growing reply about 15 times a second rather than once per token.
const FLUSH_MS = 66

function historyOf(conversationId: string): LocalChatMessage[] {
  return (readLocalChatConversation(conversationId)?.turns ?? []).flatMap((turn) =>
    turn.error || turn.pending || !turn.content ? [] : [{ role: turn.role, content: turn.content }]
  )
}

/** Sends to the local model and streams its reply into the chat; leaving the screen stops it. */
export function useLocalChatSend(conversationId: string): {
  send: (text: string) => void
  retry: (failedTurnId: string) => void
  stop: () => void
  busy: boolean
} {
  const abortRef = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => () => abortRef.current?.abort(), [])

  const reply = useCallback(async () => {
    const controller = new AbortController()
    abortRef.current = controller
    setBusy(true)
    const messages = historyOf(conversationId)
    const settings = await loadLocalChatSettings()
    const turnId = appendLocalChatTurn(conversationId, {
      role: 'assistant',
      content: '',
      pending: true
    })
    let content = ''
    let reasoning = ''
    let flushedAt = 0
    const flush = (force: boolean) => {
      const now = Date.now()
      if (force || now - flushedAt >= FLUSH_MS) {
        flushedAt = now
        updateLocalChatTurn(conversationId, turnId, { content, reasoning })
      }
    }
    try {
      await streamLocalChat({
        baseUrl: settings.baseUrl,
        model: readLocalChatConversation(conversationId)?.model ?? settings.model,
        messages,
        signal: controller.signal,
        onDelta: (delta) => {
          if (delta.kind === 'content') {
            content += delta.text
          } else {
            reasoning += delta.text
          }
          flush(false)
        }
      })
      flush(true)
      if (!content && !controller.signal.aborted) {
        updateLocalChatTurn(conversationId, turnId, { empty: true })
      }
    } catch (error) {
      flush(true)
      if (!controller.signal.aborted) {
        updateLocalChatTurn(conversationId, turnId, {
          error: error instanceof Error ? error.message : String(error)
        })
      }
    } finally {
      if (controller.signal.aborted && !content) {
        // Stopped before any text: drop the empty bubble.
        removeLocalChatTurn(conversationId, turnId)
      } else {
        updateLocalChatTurn(conversationId, turnId, { pending: false })
      }
      if (abortRef.current === controller) {
        abortRef.current = null
        setBusy(false)
      }
    }
  }, [conversationId])

  const send = useCallback(
    (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || abortRef.current) {
        return
      }
      appendLocalChatTurn(conversationId, { role: 'user', content: trimmed })
      void reply()
    },
    [conversationId, reply]
  )

  const retry = useCallback(
    (failedTurnId: string) => {
      if (abortRef.current) {
        return
      }
      removeLocalChatTurn(conversationId, failedTurnId)
      void reply()
    },
    [conversationId, reply]
  )

  const stop = useCallback(() => abortRef.current?.abort(), [])

  return { send, retry, stop, busy }
}
