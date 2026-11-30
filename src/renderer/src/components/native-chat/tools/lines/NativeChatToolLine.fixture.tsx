import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { NativeChatToolLine } from './NativeChatToolLine'

const sshCall = {
  type: 'tool-call' as const,
  name: 'Bash',
  callId: 'b1',
  state: 'completed' as const,
  input: {
    command:
      "ssh -o BatchMode=yes mac 'curl -s http://127.0.0.1:1234/v1/models | jq -r .data[].id; ~/.lmstudio/bin/lms ps'",
    description: 'Check which model the Mac has loaded'
  }
}
const sshResult = {
  type: 'tool-result' as const,
  callId: 'b1',
  output: 'qwen3.8-flash-next\nqwen3.8-flash-next  LOADED  3-bit'
}
const psCall = {
  type: 'tool-call' as const,
  name: 'PowerShell',
  callId: 'p1',
  state: 'completed' as const,
  input: {
    command: '(Get-Item node_modules\\bun\\bin\\bun.exe).Length',
    description: 'Check bun binary size'
  }
}
const psResult = { type: 'tool-result' as const, callId: 'p1', output: '115281496' }
const bareCall = {
  type: 'tool-call' as const,
  name: 'terminal',
  callId: 't1',
  state: 'completed' as const,
  input: { command: 'git status --short' }
}

export const describedCommands = defineFixture({
  width: 560,
  render: () => (
    <div className="native-chat-appearance p-3">
      <NativeChatToolLine block={sshCall} result={sshResult} />
      <NativeChatToolLine block={psCall} result={psResult} />
      <NativeChatToolLine block={bareCall} />
    </div>
  ),
  interact: async (frame) => {
    frame.querySelector<HTMLButtonElement>('button')?.click()
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
})
