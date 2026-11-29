import { describe, expect, it } from 'vitest'
import { formatCompactTokens, formatResetIn, formatSessionElapsed } from './session-panel-format'

describe('formatSessionElapsed', () => {
  it('is precise while short and coarse once long', () => {
    expect(formatSessionElapsed(-5)).toBe('0s')
    expect(formatSessionElapsed(45_400)).toBe('45s')
    expect(formatSessionElapsed(725_000)).toBe('12m 05s')
    expect(formatSessionElapsed(2 * 3_600_000 + 14 * 60_000 + 59_000)).toBe('2h 14m')
    expect(formatSessionElapsed(26 * 3_600_000)).toBe('1d 2h')
  })
})

describe('formatCompactTokens', () => {
  it('abbreviates thousands and millions', () => {
    expect(formatCompactTokens(999)).toBe('999')
    expect(formatCompactTokens(1_234)).toBe('1.2K')
    expect(formatCompactTokens(45_600)).toBe('46K')
    expect(formatCompactTokens(4_500_000)).toBe('4.5M')
  })
})

describe('formatResetIn', () => {
  it('is null for unknown or past resets', () => {
    expect(formatResetIn(null, 1_000)).toBeNull()
    expect(formatResetIn(500, 1_000)).toBeNull()
    expect(formatResetIn(1_000 + 3_725_000, 1_000)).toBe('1h 02m')
  })
})
