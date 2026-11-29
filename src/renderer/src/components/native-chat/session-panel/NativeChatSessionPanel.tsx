import { MessageSquare } from 'lucide-react'
import { Separator } from '@/components/ui/separator'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { getActivePaneKeyForWorktree } from '../../sidebar/workspace-card/activity/focused-agent-row-highlight'
import { NativeChatSessionConnectorsSection } from '../session-menu/NativeChatSessionConnectorsSection'
import { NativeChatSessionContextSection } from '../session-menu/NativeChatSessionContextSection'
import { NativeChatSessionEnvironmentSection } from '../session-menu/NativeChatSessionEnvironmentSection'
import { useNativeChatSessionHost } from '../session-menu/use-native-chat-session-host'
import { useNativeChatSessionWorkspace } from '../session-menu/use-native-chat-session-workspace'
import { NativeChatSessionChangesSection } from './NativeChatSessionChangesSection'
import {
  pickNativeChatSessionPanelEntry,
  useNativeChatSessionPanelEntries,
  type NativeChatSessionPanelEntry
} from './native-chat-session-panel-registry'

const noop = (): void => {}

function SessionPanelEmpty(): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      data-native-chat-session-panel-empty=""
      className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center"
    >
      <MessageSquare className="size-5 text-muted-foreground" aria-hidden="true" />
      <p className="text-sm text-foreground">
        {t('components.native-chat.sessionPanel.emptyTitle', 'No chat in focus')}
      </p>
      <p className="text-xs text-muted-foreground">
        {t(
          'components.native-chat.sessionPanel.emptyBody',
          'Open an agent chat to see where it runs, its context and its connectors.'
        )}
      </p>
    </div>
  )
}

function SessionPanelBody({ entry }: { entry: NativeChatSessionPanelEntry }): React.JSX.Element {
  const workspace = useNativeChatSessionWorkspace(entry.source.worktreeId)
  const host = useNativeChatSessionHost(workspace.hostId)
  return (
    <div
      data-native-chat-session-panel=""
      className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto"
    >
      <NativeChatSessionEnvironmentSection
        workspace={workspace}
        host={host}
        showBranch
        onDone={noop}
      />
      <Separator />
      <NativeChatSessionContextSection usage={entry.contextUsage} />
      <Separator />
      <NativeChatSessionConnectorsSection source={entry.source} onDone={noop} />
      {workspace.repo ? (
        <NativeChatSessionChangesSection worktreeId={entry.source.worktreeId} />
      ) : null}
    </div>
  )
}

/** The right sidebar's Session tab: the focused native chat's environment, context, connectors and changes. */
export function NativeChatSessionPanel(): React.JSX.Element {
  const entries = useNativeChatSessionPanelEntries()
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  const focusedPaneKey = useAppStore((state) =>
    state.activeWorktreeId ? getActivePaneKeyForWorktree(state, state.activeWorktreeId) : null
  )
  const entry = pickNativeChatSessionPanelEntry(entries, focusedPaneKey, activeWorktreeId)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {entry ? (
        // A new chat gets fresh connector state instead of the previous chat's list.
        <SessionPanelBody key={`${entry.paneKey}:${entry.source.sessionId}`} entry={entry} />
      ) : (
        <SessionPanelEmpty />
      )}
    </div>
  )
}

export default NativeChatSessionPanel
