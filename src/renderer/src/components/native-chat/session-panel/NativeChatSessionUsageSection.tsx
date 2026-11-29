import { useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'
import { useNow } from '@/lib/window-activity/use-now'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { useOwnerUsageRateLimits } from '../../status-bar/usage/use-owner-usage-rate-limits'
import type {
  ProviderRateLimits,
  RateLimitWindow
} from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import type { LocalTeamUsageSummary } from '../../../../../shared/local-team-usage/local-team-usage-types'
import { formatCompactTokens, formatResetIn } from './session-panel-format'
import { localTeamToday, todayKey } from './session-panel-local-team'

const LOCAL_TEAM_REFRESH_MS = 60_000

const PROVIDER_LABELS: Record<ProviderRateLimits['provider'], string> = {
  claude: 'Claude',
  codex: 'Codex',
  'opencode-go': 'OpenCode Go',
  kimi: 'Kimi',
  minimax: 'MiniMax',
  grok: 'Grok',
  cursor: 'Cursor',
  zcode: 'Z Code',
  muse: 'Muse'
}

function UsageMeter({
  label,
  window,
  now
}: {
  label: string
  window: RateLimitWindow
  now: number
}): React.JSX.Element {
  const t = useTranslate()
  const used = Math.min(100, Math.max(0, Math.round(window.usedPercent)))
  const resetIn = formatResetIn(window.resetsAt, now)
  return (
    <div className="space-y-0.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular-nums text-foreground">
          {used}%
          {resetIn ? (
            <span className="text-muted-foreground">
              {' · '}
              {t('components.native-chat.sessionPanel.resetsIn', 'resets in {{duration}}', {
                duration: resetIn
              })}
            </span>
          ) : null}
        </span>
      </div>
      <div className="h-1 rounded-full bg-muted">
        <div
          className={cn(
            'h-full rounded-full',
            used >= 90 ? 'bg-destructive' : used >= 70 ? 'bg-chat-warning' : 'bg-primary/70'
          )}
          style={{ width: `${used}%` }}
        />
      </div>
    </div>
  )
}

/** Each signed-in provider's plan windows, from the same reading the status bar shows. */
function PlanLimits({ now }: { now: number }): React.JSX.Element | null {
  const t = useTranslate()
  const local = useAppStore((state) => state.rateLimits)
  const { rateLimits } = useOwnerUsageRateLimits(local)
  const providers = [
    rateLimits.claude,
    rateLimits.codex,
    rateLimits.opencodeGo,
    rateLimits.kimi,
    rateLimits.minimax,
    rateLimits.grok,
    rateLimits.cursor,
    rateLimits.zcode,
    rateLimits.muse
  ].filter(
    (provider): provider is ProviderRateLimits =>
      !!provider && (provider.session !== null || provider.weekly !== null)
  )
  if (providers.length === 0) {
    return null
  }
  return (
    <div className="space-y-2">
      {providers.map((provider) => (
        <div key={provider.provider} className="space-y-1">
          <p className="text-xs font-medium text-foreground">
            {PROVIDER_LABELS[provider.provider]}
          </p>
          {provider.session ? (
            <UsageMeter
              label={t('components.native-chat.sessionPanel.sessionWindow', '5-hour')}
              window={provider.session}
              now={now}
            />
          ) : null}
          {provider.weekly ? (
            <UsageMeter
              label={t('components.native-chat.sessionPanel.weeklyWindow', 'Weekly')}
              window={provider.weekly}
              now={now}
            />
          ) : null}
        </div>
      ))}
    </div>
  )
}

/** The Hermes bots' day on the Mac, re-read every minute while the tab is open. */
function useLocalTeamSummary(): LocalTeamUsageSummary | null {
  const [summary, setSummary] = useState<LocalTeamUsageSummary | null>(null)
  useEffect(() => {
    // The web client's api has no local team bridge.
    const api: typeof window.api.localTeamUsage | undefined = window.api.localTeamUsage
    if (!api) {
      return
    }
    let disposed = false
    const read = (): void => {
      void api
        .get()
        .then((result) => {
          if (!disposed && result.status === 'ok') {
            setSummary(result.summary)
          }
        })
        .catch(() => undefined)
    }
    read()
    // Paused while the window is hidden and slowed while unfocused; catches up when shown.
    const stop = installWindowVisibilityInterval({
      run: read,
      intervalMs: LOCAL_TEAM_REFRESH_MS,
      slowWhileUnfocused: true
    })
    return () => {
      disposed = true
      stop()
    }
  }, [])
  return summary
}

function LocalTeamToday({ now }: { now: number }): React.JSX.Element | null {
  const t = useTranslate()
  const summary = useLocalTeamSummary()
  if (!summary) {
    return null
  }
  const today = localTeamToday(summary, todayKey(now))
  return (
    <div className="space-y-0.5">
      <p className="text-xs font-medium text-foreground">
        {t('components.native-chat.sessionPanel.localTeam', 'Local team (Mac)')}
      </p>
      <dl className="grid grid-cols-3 gap-1 text-xs">
        <div>
          <dt className="text-muted-foreground">
            {t('components.native-chat.sessionPanel.tasksToday', 'Tasks today')}
          </dt>
          <dd className="tabular-nums text-foreground">{today.sessions}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            {t('components.native-chat.sessionPanel.tokensToday', 'Tokens today')}
          </dt>
          <dd className="tabular-nums text-foreground">{formatCompactTokens(today.tokens)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            {t('components.native-chat.sessionPanel.tokensSaved', 'Saved, all time')}
          </dt>
          <dd className="tabular-nums text-foreground">
            {formatCompactTokens(summary.delegated.tokensSaved)}
          </dd>
        </div>
      </dl>
      {today.latest ? (
        <p className="truncate text-xs text-muted-foreground" title={today.latest.title ?? ''}>
          {t('components.native-chat.sessionPanel.latestBot', 'Latest: {{bot}}', {
            bot: today.latest.profile
          })}
          {today.latest.title ? ` · ${today.latest.title}` : ''}
        </p>
      ) : null}
    </div>
  )
}

/** Plan limits and the local team's day: the few usage numbers worth watching while working. */
export function NativeChatSessionUsageSection(): React.JSX.Element {
  const t = useTranslate()
  // Reset countdowns move by the minute.
  const now = useNow(30_000)
  return (
    <section data-native-chat-session-usage="" className="space-y-3 px-3 py-2.5">
      <h3 className="text-sm font-medium text-foreground">
        {t('components.native-chat.sessionPanel.usage', 'Usage')}
      </h3>
      <PlanLimits now={now} />
      <LocalTeamToday now={now} />
      <button
        type="button"
        data-native-chat-session-open-stats=""
        className="inline-flex items-center gap-1 rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => {
          const { openSettingsTarget, openSettingsPage } = useAppStore.getState()
          openSettingsTarget({ pane: 'stats', repoId: null, hostScope: { kind: 'local' } })
          openSettingsPage()
        }}
      >
        {t('components.native-chat.sessionPanel.allUsage', 'All usage in Stats & Usage')}
        <ArrowUpRight className="size-3" aria-hidden="true" />
      </button>
    </section>
  )
}
