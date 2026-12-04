import { useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import type { AgentSessionBackgroundTask } from '../../../../../../src/shared/agent-session/background-tasks/agent-session-background-task-wire'
import type { BackgroundTaskGroup } from '../../../../../../src/shared/agent-status/presentation/background-tasks/background-task-roster'
import { backgroundTaskRowElapsedLabel } from '../../../../../../src/shared/agent-status/presentation/background-tasks/background-task-roster'
import {
  buildBackgroundTasksSheet,
  type BackgroundTaskSheetCard
} from '../../../../../../src/shared/agent-status/presentation/background-tasks/background-tasks-sheet'
import { formatContextTokenCount } from '../../../../../../src/shared/native-chat/native-chat-context-usage-summary'
import { BottomDrawer } from '../../../../components/bottom-drawer/BottomDrawer'
import { SectionHeader } from '../../../../components/list/ListGroup'
import { SheetHeader } from '../../../../components/nav-bar/SheetHeader'
import { AgentStateDot } from '../../../../agents/presentation/AgentStateDot'
import { useNow } from '../../../../hooks/use-now'
import type { Translate } from '../../../../i18n/mobile-i18n'
import { useMobileTranslation } from '../../../../i18n/use-mobile-translation'
import { radii, spacing, typography } from '../../../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../../../theme/themed-styles'
import {
  mobileAgentChildRowName,
  mobileAgentChildRowText,
  mobileAgentChildStateLabel
} from '../../../../worktree/agent-lineage/mobile-agent-child-row-text'
import { BackgroundTaskKindIcon } from './background-task-kind-icon'

function kindLabel(kind: AgentSessionBackgroundTask['kind'], t: Translate): string {
  switch (kind) {
    case 'agent':
      return t('session.backgroundTask.kindAgent', 'Agent')
    case 'workflow':
      return t('session.backgroundTask.kindWorkflow', 'Workflow')
    case 'command':
      return t('session.backgroundTask.kindShell', 'Shell')
    case 'monitor':
      return t('session.backgroundTask.kindMonitor', 'Monitor')
    case 'unknown':
      return t('session.backgroundTask.kindTask', 'Task')
  }
}

function RunningCard({
  card,
  now,
  hostNow
}: {
  card: BackgroundTaskSheetCard
  now: number
  hostNow: number
}): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const { row, agents, tokens } = card
  const { trail } = mobileAgentChildRowText(row, now, t)
  const elapsed = backgroundTaskRowElapsedLabel(row, hostNow)
  const counts = [
    agents.length > 0
      ? t('session.backgroundTask.countAgents_other', '{{count}} agents', { count: agents.length })
      : null,
    tokens !== undefined
      ? t('session.backgroundTask.sheetTokens', '{{value0}} tokens', {
          value0: formatContextTokenCount(tokens)
        })
      : null
  ].filter((part): part is string => part !== null)
  return (
    <View style={styles.card} testID="background-tasks-sheet-running">
      <View style={styles.titleRow}>
        <AgentStateDot state={row.displayState} />
        <Text style={styles.title} numberOfLines={2}>
          {mobileAgentChildRowName(row, t)}
        </Text>
      </View>
      <Text style={styles.meta}>
        <Text style={styles.kind}>{kindLabel(row.kind, t)}</Text>
        {elapsed ? `   ${elapsed}` : ''}
      </Text>
      {counts.length > 0 ? <Text style={styles.meta}>{counts.join('   ')}</Text> : null}
      {trail ? <Text style={styles.description}>{trail}</Text> : null}
      {agents.length > 0 ? (
        <View style={styles.table}>
          <View style={styles.tableRow}>
            <Text style={[styles.cellName, styles.muted]}>
              {t('session.backgroundTask.sheetAgent', 'Agent')}
            </Text>
            <Text style={[styles.cellNum, styles.muted]}>
              {t('session.backgroundTask.sheetTokensColumn', 'Tokens')}
            </Text>
            <Text style={[styles.cellNum, styles.muted]}>
              {t('session.backgroundTask.sheetTime', 'Time')}
            </Text>
          </View>
          {agents.map((agent) => (
            <View key={agent.id} style={styles.tableRow}>
              <Text style={styles.cellName} numberOfLines={1}>
                {mobileAgentChildRowName(agent, t)}
              </Text>
              <Text style={styles.cellNum}>
                {agent.totalTokens !== undefined ? formatContextTokenCount(agent.totalTokens) : ''}
              </Text>
              <Text style={styles.cellNum}>
                {backgroundTaskRowElapsedLabel(agent, hostNow) ?? ''}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  )
}

function FinishedCard({ card }: { card: BackgroundTaskSheetCard }): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const { row } = card
  return (
    <View style={[styles.card, styles.finished]} testID="background-tasks-sheet-finished">
      <BackgroundTaskKindIcon kind={row.kind} size={18} />
      <View style={styles.finishedText}>
        <Text style={styles.title} numberOfLines={2}>
          {mobileAgentChildRowName(row, t)}
        </Text>
        <Text style={styles.meta}>
          <Text style={styles.kind}>{kindLabel(row.kind, t)}</Text>
          {`   ${mobileAgentChildStateLabel(row.displayState, t)}`}
        </Text>
      </View>
    </View>
  )
}

/** "All tasks" in the strip, and the sheet it opens: running work as cards, finished work below. */
export function MobileBackgroundTasksSheetButton({
  groups,
  hostClockOffsetMs
}: {
  groups: readonly BackgroundTaskGroup[]
  hostClockOffsetMs: number
}): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const [open, setOpen] = useState(false)
  const [showRunning, setShowRunning] = useState(true)
  const [showFinished, setShowFinished] = useState(true)
  const sheet = useMemo(() => buildBackgroundTasksSheet(groups), [groups])
  const now = useNow(1_000, open && sheet.running.length > 0)
  const hostNow = now - hostClockOffsetMs
  return (
    <>
      <Pressable
        accessibilityRole="button"
        hitSlop={6}
        style={styles.open}
        onPress={() => setOpen(true)}
        testID="background-tasks-sheet-open"
      >
        <Text style={styles.openLabel}>{t('session.backgroundTask.sheetOpen', 'All tasks')}</Text>
      </Pressable>
      <BottomDrawer visible={open} onClose={() => setOpen(false)} contentScrollable>
        <SheetHeader
          title={t('session.backgroundTask.sheetTitle', 'Background tasks')}
          onClose={() => setOpen(false)}
        />
        {sheet.running.length > 0 ? (
          <>
            <SectionHeader
              title={t('session.backgroundTask.sheetRunning', 'Running')}
              expanded={showRunning}
              onToggle={() => setShowRunning(!showRunning)}
              first
            />
            {showRunning
              ? sheet.running.map((card) => (
                  <RunningCard key={card.row.id} card={card} now={now} hostNow={hostNow} />
                ))
              : null}
          </>
        ) : null}
        {sheet.finished.length > 0 ? (
          <>
            <SectionHeader
              title={t('session.backgroundTask.sheetFinished', 'Finished')}
              count={sheet.finished.length}
              expanded={showFinished}
              onToggle={() => setShowFinished(!showFinished)}
              first={sheet.running.length === 0}
            />
            {showFinished
              ? sheet.finished.map((card) => <FinishedCard key={card.row.id} card={card} />)
              : null}
          </>
        ) : null}
        {sheet.running.length + sheet.finished.length === 0 ? (
          <Text style={styles.empty}>
            {t('session.backgroundTask.sheetEmpty', 'No background tasks in this chat.')}
          </Text>
        ) : null}
      </BottomDrawer>
    </>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  open: {
    alignSelf: 'flex-start',
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: spacing.md
  },
  openLabel: {
    color: colors.textPrimary,
    fontSize: typography.metaSize,
    fontWeight: '500'
  },
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    gap: spacing.xs,
    borderRadius: radii.surface,
    backgroundColor: colors.sheetGroup
  },
  finished: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md
  },
  finishedText: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  title: {
    flexShrink: 1,
    color: colors.textPrimary,
    fontSize: typography.bodySize,
    fontWeight: '500'
  },
  meta: {
    color: colors.textMuted,
    fontSize: typography.metaSize,
    fontVariant: ['tabular-nums']
  },
  kind: {
    color: colors.textPrimary
  },
  description: {
    color: colors.textSecondary,
    fontSize: typography.metaSize
  },
  table: {
    marginTop: spacing.xs,
    gap: 2
  },
  tableRow: {
    flexDirection: 'row',
    gap: spacing.sm
  },
  cellName: {
    flex: 1,
    minWidth: 0,
    color: colors.textPrimary,
    fontSize: typography.metaSize
  },
  cellNum: {
    minWidth: 52,
    textAlign: 'right',
    color: colors.textPrimary,
    fontSize: typography.metaSize,
    fontVariant: ['tabular-nums']
  },
  muted: {
    color: colors.textMuted
  },
  empty: {
    color: colors.textMuted,
    fontSize: typography.metaSize,
    padding: spacing.lg
  }
}))
