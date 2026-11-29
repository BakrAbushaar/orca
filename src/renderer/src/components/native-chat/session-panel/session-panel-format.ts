/** `45s`, `12m 05s`, `2h 14m`: precise while short, coarse once long. */
export function formatSessionElapsed(deltaMs: number): string {
  const seconds = Math.max(0, Math.floor(deltaMs / 1000))
  if (seconds < 60) {
    return `${seconds}s`
  }
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) {
    return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`
  }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    return `${hours}h ${String(minutes % 60).padStart(2, '0')}m`
  }
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

/** `12.3K`, `4.5M`: token counts at a glance. */
export function formatCompactTokens(tokens: number): string {
  if (tokens < 1_000) {
    return String(Math.round(tokens))
  }
  if (tokens < 1_000_000) {
    return `${(tokens / 1_000).toFixed(tokens < 10_000 ? 1 : 0)}K`
  }
  return `${(tokens / 1_000_000).toFixed(1)}M`
}

/** `resets in 2h 05m` from a reset timestamp; null when unknown or past. */
export function formatResetIn(resetsAt: number | null, now: number): string | null {
  if (resetsAt === null || resetsAt <= now) {
    return null
  }
  return formatSessionElapsed(resetsAt - now)
}
