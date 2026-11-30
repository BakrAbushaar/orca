import React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import {
  setFileExplorerRightColumn,
  useFileExplorerRightColumn,
  type FileExplorerRightColumn
} from './file-explorer-right-column'

const NEXT: Record<Exclude<FileExplorerRightColumn, 'off'>, FileExplorerRightColumn> = {
  date: 'size',
  size: 'lines',
  lines: 'date'
}

export function useRightColumnLabel(): (column: FileExplorerRightColumn) => string {
  const t = useTranslate()
  return (column) =>
    column === 'date'
      ? t('fileExplorer.columns.modified', 'Modified')
      : column === 'size'
        ? t('fileExplorer.columns.size', 'Size')
        : column === 'lines'
          ? t('fileExplorer.columns.lines', 'Lines')
          : t('fileExplorer.columns.none', 'None')
}

/** Name / right-column headers; clicking the right one cycles Modified, Size and Lines. */
export function FileExplorerColumnHeaders(): React.JSX.Element | null {
  const t = useTranslate()
  const column = useFileExplorerRightColumn()
  const label = useRightColumnLabel()
  if (column === 'off') {
    return null
  }
  return (
    <div className="flex h-5 min-h-5 items-center px-2 pl-[2.375rem] text-[10px] text-muted-foreground">
      <span className="flex-1">{t('fileExplorer.columns.name', 'Name')}</span>
      <button
        type="button"
        className="rounded-sm px-1 hover:bg-accent hover:text-foreground"
        title={t('fileExplorer.columns.cycle', 'Show {{next}} instead', {
          next: label(NEXT[column])
        })}
        onClick={() => setFileExplorerRightColumn(NEXT[column])}
      >
        {label(column)}
      </button>
    </div>
  )
}
