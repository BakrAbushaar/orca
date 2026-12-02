/** Where LocalAI keeps the screen agent (github.com/BakrAbushaar/local-ai-lab, scripts/screen_agent.py). */
export const SCREEN_AGENT_SCRIPT = '$env:USERPROFILE\\LocalAI\\scripts\\screen_agent.py'

/**
 * One argument for a native program run from Windows PowerShell 5.1: single quotes keep `$` and
 * backticks literal, and `\"` keeps an inner double quote, which 5.1 would otherwise pass unescaped
 * and so split the argument. Line breaks become spaces; trailing backslashes would escape the
 * closing quote, so they are dropped.
 */
export function powershellNativeArg(value: string): string {
  const text = value.replace(/\s+/g, ' ').trim().replace(/\\+$/, '')
  return `'${text.replace(/'/g, "''").replace(/"/g, '\\"')}'`
}

/** The PowerShell line that starts the screen agent on `app`'s window with `task`. */
export function screenAgentCommand(task: string, app: string): string {
  return `python "${SCREEN_AGENT_SCRIPT}" --app ${powershellNativeArg(app)} ${powershellNativeArg(task)}`
}
