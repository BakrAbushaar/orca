import type { ProcessFlowAgent } from './process-flow-types'

/** The link a model call crosses: the provider's API, or HTTP to the local model server. */
export function modelHop(agent: ProcessFlowAgent): string {
  if (agent.thinksOn === 'models') {
    return 'HTTP'
  }
  return agent.agentLabel.startsWith('Claude')
    ? 'Claude API'
    : agent.agentLabel.startsWith('Codex')
      ? 'OpenAI API'
      : 'API'
}

export function botProfileFromInput(toolInput: string | undefined): string | null {
  return toolInput ? (/"bot"\s*:\s*"([\w-]+)"/.exec(toolInput)?.[1] ?? null) : null
}

/** mcp__hermes-team__ask_bot reads as "ask_bot", detailed "deep · <task>"; other tools keep their input. */
export function toolStepText(toolName: string, toolInput = ''): { title: string; detail: string } {
  const mcp = /^mcp__(.+?)__(.+)$/.exec(toolName)
  if (!mcp) {
    return { title: toolName, detail: toolInput }
  }
  const bot = botProfileFromInput(toolInput)
  const task = /"task"\s*:\s*"([^"]*)/.exec(toolInput)?.[1]
  const detail = bot ? [bot, task].filter(Boolean).join(' · ') : toolInput || mcp[1]!
  return { title: mcp[2]!, detail }
}
