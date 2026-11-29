import { ArrowUpRight } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { Separator } from '@/components/ui/separator'
import { DiffLineCounts } from '../../right-sidebar/source-control/listing/diff-line-counts'

type ChangesSummary = { files: number; added: number; removed: number; huge: boolean } | null

/** Uncommitted changes from the status Orca already polls for the active workspace; null when unread. */
function useWorktreeChangesSummary(worktreeId: string | undefined): ChangesSummary {
  return useAppStore(
    useShallow((state) => {
      const entries = worktreeId ? state.gitStatusByWorktree[worktreeId] : undefined
      if (!worktreeId || !entries) {
        return null
      }
      const paths = new Set<string>()
      let added = 0
      let removed = 0
      for (const entry of entries) {
        paths.add(entry.path)
        added += entry.added ?? 0
        removed += entry.removed ?? 0
      }
      return {
        files: paths.size,
        added,
        removed,
        huge: state.gitStatusHugeByWorktree[worktreeId] !== undefined
      }
    })
  )
}

/** Changed files and lines in the chat's workspace; commits and pull requests stay in Source Control. */
export function NativeChatSessionChangesSection({
  worktreeId
}: {
  worktreeId: string | undefined
}): React.JSX.Element | null {
  const t = useTranslate()
  const summary = useWorktreeChangesSummary(worktreeId)
  if (!summary) {
    return null
  }
  return (
    <>
      <Separator />
      <section data-native-chat-session-changes="" className="px-3 py-2.5">
        <h3 className="text-sm font-medium text-foreground">
          {t('components.native-chat.sessionPanel.changes', 'Changes')}
        </h3>
        {summary.files === 0 ? (
          <p className="mt-1 text-xs text-muted-foreground">
            {t('components.native-chat.sessionPanel.noChanges', 'No uncommitted changes.')}
          </p>
        ) : (
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
            <span>
              {summary.huge
                ? t('components.native-chat.sessionPanel.manyFiles', 'Too many files to list')
                : t('components.native-chat.sessionPanel.files', '{{count}} files changed', {
                    count: summary.files,
                    defaultValue_one: '{{count}} file changed'
                  })}
            </span>
            {summary.huge ? null : (
              <DiffLineCounts added={summary.added} removed={summary.removed} size="sm" />
            )}
          </p>
        )}
        <button
          type="button"
          data-native-chat-session-open-source-control=""
          className="mt-2 inline-flex items-center gap-1 rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => useAppStore.getState().setRightSidebarTab('source-control')}
        >
          {t(
            'components.native-chat.sessionPanel.reviewInSourceControl',
            'Review, commit or create a PR in Source Control'
          )}
          <ArrowUpRight className="size-3" aria-hidden="true" />
        </button>
      </section>
    </>
  )
}
