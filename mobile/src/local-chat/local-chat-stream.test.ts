import { describe, expect, it, vi } from 'vitest'

vi.mock('expo/fetch', () => ({ fetch: vi.fn() }))

const { LocalChatSseDecoder, LocalChatServerError, localChatEndpoint } =
  await import('./local-chat-stream')

type StreamDelta = { role?: string; content?: string; reasoning_content?: string }

const chunk = (delta: StreamDelta) => `data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`

describe('LocalChatSseDecoder', () => {
  it('joins events split mid-line and separates thinking from the answer', () => {
    const stream =
      chunk({ role: 'assistant', reasoning_content: 'We need' }) +
      chunk({ content: 'Hi ' }) +
      chunk({ content: 'there' }) +
      'data: [DONE]\n\n' +
      chunk({ content: 'after done' })
    const decoder = new LocalChatSseDecoder()
    const deltas = [stream.slice(0, 37), stream.slice(37, 120), stream.slice(120)].flatMap((part) =>
      decoder.push(part)
    )
    expect([...deltas, ...decoder.finish()]).toEqual([
      { kind: 'reasoning', text: 'We need' },
      { kind: 'content', text: 'Hi ' },
      { kind: 'content', text: 'there' }
    ])
  })

  it('reads a final event with no trailing newline, and CRLF lines', () => {
    const decoder = new LocalChatSseDecoder()
    expect(
      decoder.push(': keep-alive\r\ndata: {"choices":[{"delta":{"content":"a"}}]}\r\n')
    ).toEqual([{ kind: 'content', text: 'a' }])
    decoder.push('data: {"choices":[{"delta":{"content":"b"}}]}')
    expect(decoder.finish()).toEqual([{ kind: 'content', text: 'b' }])
  })

  it('turns an error event into a server error', () => {
    const decoder = new LocalChatSseDecoder()
    expect(() => decoder.push('data: {"error":{"message":"Model not loaded"}}\n')).toThrow(
      new LocalChatServerError('Model not loaded')
    )
  })
})

describe('localChatEndpoint', () => {
  it('joins the base URL and path once, whatever slashes the user typed', () => {
    expect(localChatEndpoint(' http://192.168.1.240:1235/v1// ', 'models')).toBe(
      'http://192.168.1.240:1235/v1/models'
    )
  })
})
