import { useSyncExternalStore } from 'react'
import { getIntlLocale } from '@/i18n/i18n'

export type FileExplorerRightColumn = 'date' | 'size' | 'lines' | 'off'

const COLUMNS: readonly FileExplorerRightColumn[] = ['date', 'size', 'lines', 'off']
const STORAGE_KEY = 'orca.fileExplorer.rightColumn'
const listeners = new Set<() => void>()

function read(): FileExplorerRightColumn {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return COLUMNS.includes(saved as FileExplorerRightColumn)
      ? (saved as FileExplorerRightColumn)
      : 'date'
  } catch {
    return 'date'
  }
}

export function setFileExplorerRightColumn(column: FileExplorerRightColumn): void {
  try {
    localStorage.setItem(STORAGE_KEY, column)
  } catch {
    // Private storage off: the choice lasts until the window reloads.
  }
  for (const listener of listeners) {
    listener()
  }
}

/** The right column every explorer shows; the choice survives restarts. */
export function useFileExplorerRightColumn(): FileExplorerRightColumn {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    read,
    read
  )
}

const pad = (value: number): string => String(value).padStart(2, '0')

export function formatModified(mtimeMs: number): string {
  const date = new Date(mtimeMs)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`
}

export function formatLines(lines: number): string {
  return lines.toLocaleString(getIntlLocale())
}
