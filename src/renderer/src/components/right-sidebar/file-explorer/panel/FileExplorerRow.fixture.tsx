import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { TreeNode } from '../tree/file-explorer-types'
import type { FileExplorerAgentActivity } from '../tree/file-explorer-agent-activity'
import { FileExplorerRow, type FileExplorerRowProps } from './FileExplorerRow'
import { FileExplorerColumnHeaders } from './FileExplorerColumnHeaders'

const noop = (): void => {}

const base: Omit<FileExplorerRowProps, 'node'> = {
  isExpanded: false,
  isLoading: false,
  isSelected: false,
  isFlashing: false,
  selectedPaths: new Set(),
  nodeStatus: null,
  statusColor: null,
  isIgnored: false,
  deleteShortcutLabel: 'Del',
  canOpenInOrcaBrowser: false,
  canCollapseFolderSubtree: true,
  targetDir: '/repo',
  targetDepth: 0,
  selectionSize: 1,
  onClick: noop,
  onDoubleClick: noop,
  onViewFile: noop,
  onContextMenuSelect: noop,
  onCopyPaths: noop,
  onStartNew: noop,
  onStartRename: noop,
  onDuplicate: noop,
  onAddFolderAsProject: noop,
  canAddAsProject: false,
  onOpenInTerminal: noop,
  onRequestDelete: noop,
  onCollapseFolderSubtree: noop,
  onFindInFolder: noop,
  onMoveDrop: noop,
  onDragTargetChange: noop,
  onDragSourceChange: noop,
  onDragExpandDir: noop,
  onNativeDragTargetChange: noop,
  onNativeDragExpandDir: noop
}

const node = (name: string, depth: number, isDirectory = false): TreeNode => ({
  name,
  path: `/repo/${name}`,
  relativePath: name,
  isDirectory,
  depth
})

const rows: {
  node: TreeNode
  expanded?: boolean
  date: string
  activity?: FileExplorerAgentActivity
  modified?: boolean
  ignored?: boolean
}[] = [
  { node: node('.cache', 0, true), date: '', ignored: true },
  {
    node: node('custom-build', 0, true),
    expanded: true,
    date: '2026-11-29 21:52',
    activity: { kind: 'write', running: true }
  },
  {
    node: node('build.ps1', 1),
    date: '2026-11-29 21:31',
    activity: { kind: 'read', running: false }
  },
  {
    node: node('update-orca.ps1', 1),
    date: '2026-11-30 04:03',
    activity: { kind: 'write', running: true },
    modified: true
  },
  { node: node('README.md', 1), date: '2026-11-29 21:52' },
  { node: node('package.json', 0), date: '2026-11-29 21:19' }
]

export const rowsWithColumns = defineFixture({
  width: 440,
  render: () => (
    <div className="bg-sidebar py-1">
      <FileExplorerColumnHeaders />
      {rows.map((row) => (
        <FileExplorerRow
          key={row.node.path}
          {...base}
          node={row.node}
          isExpanded={row.expanded ?? false}
          nodeStatus={row.modified ? 'modified' : null}
          statusColor={row.modified ? 'var(--git-decoration-modified)' : null}
          isIgnored={row.ignored ?? false}
          rightColumnText={row.date}
          agentActivity={row.activity}
        />
      ))}
    </div>
  )
})
