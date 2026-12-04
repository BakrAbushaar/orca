// SDK entrypoints hide these Claude tools unless their variable is set: Artifact, and the task
// tools (TaskCreate/TaskUpdate) behind Orca's plan checklist. A user value still wins, matched
// case-insensitively on Windows, where claude_code_artifact=0 is the same opt-out.
const CLAUDE_TOOL_DEFAULTS = ['CLAUDE_CODE_ARTIFACT', 'CLAUDE_CODE_ENABLE_TODO_TOOLS']

export function withClaudeToolDefaults(
  env: Record<string, string>,
  platform: NodeJS.Platform = process.platform
): Record<string, string> {
  const keys = Object.keys(env).map((key) => (platform === 'win32' ? key.toUpperCase() : key))
  const missing = CLAUDE_TOOL_DEFAULTS.filter((name) => !keys.includes(name))
  return { ...env, ...Object.fromEntries(missing.map((name) => [name, '1'])) }
}
