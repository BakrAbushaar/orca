// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  PROCESS_FLOW_ENABLED_KEY,
  readProcessFlowEnabled,
  setProcessFlowEnabled,
  useProcessFlowEnabled
} from './process-flow-enabled'
import { ProcessFlowOffCard, ProcessFlowView } from './ProcessFlowView'

// The Screen agent switch reads the app store and shows only on Windows; it is not under test here.
vi.mock('./ScreenAgentToggle', () => ({ ScreenAgentToggle: () => null }))

afterEach(() => {
  cleanup()
  localStorage.removeItem(PROCESS_FLOW_ENABLED_KEY)
})

function Probe(): React.JSX.Element {
  return <p>{useProcessFlowEnabled() ? 'on' : 'off'}</p>
}

const chartSwitch = (): HTMLElement => screen.getByRole('switch', { name: 'Show the flow chart' })

describe('Flows on/off switch', () => {
  it('is on until switched off, and remembers the choice', () => {
    expect(readProcessFlowEnabled()).toBe(true)
    setProcessFlowEnabled(false)
    expect(localStorage.getItem(PROCESS_FLOW_ENABLED_KEY)).toBe('0')
    expect(readProcessFlowEnabled()).toBe(false)
    setProcessFlowEnabled(true)
    expect(readProcessFlowEnabled()).toBe(true)
  })

  it('updates every reader when flipped', () => {
    render(<Probe />)
    expect(screen.getByText('on')).toBeTruthy()
    act(() => setProcessFlowEnabled(false))
    expect(screen.getByText('off')).toBeTruthy()
  })

  it('turns off from the card header and back on from the off card', () => {
    const { container, rerender } = render(<ProcessFlowView flows={[]} />)
    expect(chartSwitch().getAttribute('aria-checked')).toBe('true')
    fireEvent.click(chartSwitch())
    expect(readProcessFlowEnabled()).toBe(false)

    rerender(<ProcessFlowOffCard />)
    expect(container.querySelector('[data-process-flow-off]')).not.toBeNull()
    expect(container.querySelector('[data-process-flow-collapse]')).toBeNull()
    expect(chartSwitch().getAttribute('aria-checked')).toBe('false')
    fireEvent.click(chartSwitch())
    expect(readProcessFlowEnabled()).toBe(true)
  })
})
