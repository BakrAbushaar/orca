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
import { NativeChatSessionAgentsSection } from './NativeChatSessionAgentsSection'
import { NativeChatSessionMachinesSection } from './NativeChatSessionMachinesSection'
import { NativeChatSessionLiveSection } from './NativeChatSessionLiveSection'
import { NativeChatSessionUsageSection } from './NativeChatSessionUsageSection'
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
      className="flex flex-col items-center justify-center gap-2 px-6 py-8 text-center"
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
    <>
      <NativeChatSessionLiveSection paneKey={entry.paneKey} />
      <Separator />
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
    </>
  )
}

/**
 * The right sidebar's Session tab: what the focused native chat is doing now, its environment,
 * context, connectors and changes, then plan limits and the local team's day.
 */
export function NativeChatSessionPanel(): React.JSX.Element {
  const entries = useNativeChatSessionPanelEntries()
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  const focusedPaneKey = useAppStore((state) =>
    state.activeWorktreeId ? getActivePaneKeyForWorktree(state, state.activeWorktreeId) : null
  )
  const entry = pickNativeChatSessionPanelEntry(entries, focusedPaneKey, activeWorktreeId)
  return (
    <div
      data-native-chat-session-panel=""
      className="scrollbar-sleek flex min-h-0 flex-1 flex-col overflow-y-auto"
    >
      <NativeChatSessionAgentsSection />
      <Separator />
      <NativeChatSessionMachinesSection />
      <Separator />
      {entry ? (
        // A new chat gets fresh connector state instead of the previous chat's list.
        <SessionPanelBody key={`${entry.paneKey}:${entry.source.sessionId}`} entry={entry} />
      ) : (
        <SessionPanelEmpty />
      )}
      <Separator />
      <NativeChatSessionUsageSection />
    </div>
  )
}

export default NativeChatSessionPanel
