import React from 'react'
import { GitBranch } from 'lucide-react'
import { useAppStore } from '@/store/index'
import { useActiveWorktree } from '@/store/workspaces/selection/use-selected-worktree'
import { useTranslate } from '@/i18n/use-translate'
import { getWorktreeGitIdentityDisplay } from '../../../../../../shared/worktree/row-display/git-identity-display'
import { AheadBehind } from '../../folder-workspaces/folder-worktree-section-header'

/** The branch under the explorer header: its name, how many files changed, and ahead/behind its upstream. */
export function FileExplorerBranchRow(): React.JSX.Element | null {
  const t = useTranslate()
  const worktree = useActiveWorktree()
  const changeCount = useAppStore((s) =>
    worktree ? (s.gitStatusByWorktree[worktree.id]?.length ?? 0) : 0
  )
  const remote = useAppStore((s) =>
    worktree ? s.remoteStatusesByWorktree[worktree.id] : undefined
  )
  if (!worktree) {
    return null
  }
  const identity = getWorktreeGitIdentityDisplay(worktree)
  const branch = !identity
    ? null
    : identity.kind === 'detached'
      ? identity.sourceControlLabel
      : identity.branchName
  if (!branch) {
    return null
  }
  return (
    <div className="flex h-6 min-h-6 items-center gap-2 border-b border-border px-2 text-[11px] text-muted-foreground">
      <span className="flex min-w-0 flex-1 items-center gap-1">
        <GitBranch className="size-3 shrink-0" />
        <span className="truncate" title={branch}>
          {branch}
        </span>
      </span>
      <span className="shrink-0 tabular-nums">
        {changeCount > 0
          ? t('fileExplorer.branch.changes', '{{count}} changes', {
              count: changeCount,
              defaultValue_one: '{{count}} change'
            })
          : t('fileExplorer.branch.clean', 'no changes')}
      </span>
      {remote?.hasUpstream ? (
        <span
          className="flex shrink-0 items-center gap-1 text-foreground"
          title={t('fileExplorer.branch.upstream', 'Ahead and behind {{upstream}}', {
            upstream: remote.upstreamName ?? ''
          })}
        >
          <AheadBehind ahead={remote.ahead} behind={remote.behind} showZero />
        </span>
      ) : null}
    </div>
  )
}
