import { useSyncExternalStore } from 'react'

export const PROCESS_FLOW_ENABLED_KEY = 'orca.processFlow.enabled'

const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The Flows card's on/off switch: on until turned off, and remembered across restarts. */
export function readProcessFlowEnabled(): boolean {
  return localStorage.getItem(PROCESS_FLOW_ENABLED_KEY) !== '0'
}

export function setProcessFlowEnabled(on: boolean): void {
  localStorage.setItem(PROCESS_FLOW_ENABLED_KEY, on ? '1' : '0')
  listeners.forEach((listener) => listener())
}

export function useProcessFlowEnabled(): boolean {
  return useSyncExternalStore(subscribe, readProcessFlowEnabled)
}
