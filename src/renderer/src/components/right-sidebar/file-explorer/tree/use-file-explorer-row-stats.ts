import { useEffect, useReducer, useRef } from 'react'
import { statRuntimePath } from '@/runtime/files/metadata/runtime-file-metadata-client'
import { readRuntimeFileContent } from '@/runtime/files/reads/runtime-file-read-client'
import type { RuntimeFileOperationArgs } from '@/runtime/files/runtime-file-client-types'
import {
  getFileExplorerOperationOwner,
  getFileExplorerOperationRoute
} from '../navigation/file-explorer-operation-owner'
import type { FileExplorerRightColumn } from '../panel/file-explorer-right-column'
import type { TreeNode } from './file-explorer-types'

export type FileExplorerRowStat = {
  size: number
  mtime: number
  /** Null for files too big or binary to count. */
  lines?: number | null
}

// Reads stay few so a remote host never sees a burst when a big folder opens.
const MAX_IN_FLIGHT = 6
// Counting lines reads the whole file; past this it is not worth the transfer.
const MAX_LINE_COUNT_BYTES = 1024 * 1024

function fileContext(
  worktreeId: string | null,
  worktreePath: string | null
): RuntimeFileOperationArgs | null {
  const route = getFileExplorerOperationRoute(getFileExplorerOperationOwner(worktreeId))
  return route
    ? { target: route.target, worktreeId, worktreePath, connectionId: route.connectionId }
    : null
}

async function countLines(
  context: RuntimeFileOperationArgs,
  node: TreeNode,
  size: number
): Promise<number | null> {
  if (size > MAX_LINE_COUNT_BYTES) {
    return null
  }
  const file = await readRuntimeFileContent({
    target: context.target,
    filePath: node.path,
    relativePath: node.relativePath,
    worktreeId: context.worktreeId ?? undefined,
    connectionId: context.connectionId
  })
  if (file.isBinary) {
    return null
  }
  if (!file.content) {
    return 0
  }
  let lines = 1
  for (let index = file.content.indexOf('\n'); index !== -1;) {
    lines++
    index = file.content.indexOf('\n', index + 1)
  }
  return file.content.endsWith('\n') ? lines - 1 : lines
}

/**
 * Size, modified time and (when shown) line counts of the rows on screen, read lazily per row.
 * Keyed by node object, so a folder refresh after a change reads its rows again.
 */
export function useFileExplorerRowStats(
  worktreeId: string | null,
  worktreePath: string | null,
  visibleNodes: readonly TreeNode[],
  column: FileExplorerRightColumn
): (node: TreeNode) => FileExplorerRowStat | undefined {
  const [, rerender] = useReducer((count: number) => count + 1, 0)
  const stats = useRef(new WeakMap<TreeNode, FileExplorerRowStat>())
  const pending = useRef(new WeakSet<TreeNode>())
  const inFlight = useRef(0)
  const queue = useRef<TreeNode[]>([])
  const owner = useRef(worktreeId)
  if (owner.current !== worktreeId) {
    owner.current = worktreeId
    stats.current = new WeakMap()
    pending.current = new WeakSet()
    queue.current = []
  }

  useEffect(() => {
    if (column === 'off') {
      return
    }
    const wantsLines = column === 'lines'
    const context = fileContext(worktreeId, worktreePath)
    if (!context) {
      return
    }
    const needs = (node: TreeNode): boolean => {
      if (pending.current.has(node)) {
        return false
      }
      const stat = stats.current.get(node)
      return !stat || (wantsLines && !node.isDirectory && stat.lines === undefined)
    }
    const visible = new Set(visibleNodes)
    queue.current = visibleNodes.filter(needs)
    const pump = (): void => {
      while (inFlight.current < MAX_IN_FLIGHT && queue.current.length > 0) {
        const node = queue.current.shift()!
        // Scrolled away while it waited: leave it for when it shows again.
        if (!visible.has(node) || !needs(node)) {
          continue
        }
        pending.current.add(node)
        inFlight.current++
        const generation = stats.current
        void (async () => {
          try {
            const known = stats.current.get(node)
            const stat = known ?? (await statRuntimePath(context, node.path))
            const lines =
              wantsLines && !node.isDirectory
                ? await countLines(context, node, stat.size).catch(() => null)
                : known?.lines
            if (generation === stats.current) {
              stats.current.set(node, { size: stat.size, mtime: stat.mtime, lines })
            }
          } catch {
            if (generation === stats.current) {
              stats.current.set(node, { size: 0, mtime: 0, lines: null })
            }
          } finally {
            pending.current.delete(node)
            inFlight.current--
            rerender()
            pump()
          }
        })()
      }
    }
    pump()
  })

  return (node) => stats.current.get(node)
}
