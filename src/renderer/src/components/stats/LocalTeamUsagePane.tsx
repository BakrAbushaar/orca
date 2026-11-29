import { useCallback, useEffect, useState } from 'react'
import { ArrowLeftRight, Bot, Clock, Cpu, PiggyBank, RefreshCw, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type {
  LocalTeamUsageResult,
  LocalTeamUsageSummary
} from '../../../../shared/local-team-usage/local-team-usage-types'
import { StatCard } from './StatCard'
import { UsageDailyTokenChart } from './UsageDailyTokenChart'
import { formatTokens } from './usage-formatters'

function formatHours(seconds: number): string {
  return `${(seconds / 3600).toFixed(1)} h`
}

function LocalTeamBots({ summary }: { summary: LocalTeamUsageSummary }): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const top = Math.max(1, ...summary.byProfile.map((entry) => entry.inputTokens))
  return (
    <section className="space-y-2 rounded-lg border border-border/50 bg-card/60 p-4">
      <h4 className="text-sm font-medium text-foreground">
        {t('auto.components.stats.LocalTeamUsagePane.byBot', 'Input tokens by bot')}
      </h4>
      <ul className="space-y-1.5">
        {summary.byProfile.map((entry) => (
          <li key={entry.profile} className="flex items-center gap-3 text-xs">
            <span className="w-20 shrink-0 truncate text-muted-foreground">{entry.profile}</span>
            <span className="h-2 min-w-0 flex-1 rounded-sm bg-muted/50">
              <span
                className="block h-full rounded-sm bg-primary/70"
                style={{ width: `${(entry.inputTokens / top) * 100}%` }}
              />
            </span>
            <span className="w-16 shrink-0 text-right tabular-nums text-foreground">
              {formatTokens(entry.inputTokens, intlLocale)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function LocalTeamRecent({ summary }: { summary: LocalTeamUsageSummary }): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const time = new Intl.DateTimeFormat(intlLocale, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
  return (
    <section className="space-y-2 rounded-lg border border-border/50 bg-card/60 p-4">
      <h4 className="text-sm font-medium text-foreground">
        {t('auto.components.stats.LocalTeamUsagePane.recent', 'Latest sessions')}
      </h4>
      <div className="overflow-x-auto">
        <table className="w-full text-xs tabular-nums">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border/50 text-left">
              <th className="py-1.5 pr-3 font-medium">
                {t('auto.components.stats.LocalTeamUsagePane.started', 'Started')}
              </th>
              <th className="py-1.5 pr-3 font-medium">
                {t('auto.components.stats.LocalTeamUsagePane.bot', 'Bot')}
              </th>
              <th className="py-1.5 pr-3 font-medium">
                {t('auto.components.stats.LocalTeamUsagePane.by', 'Started by')}
              </th>
              <th className="py-1.5 pr-3 text-right font-medium">
                {t('auto.components.stats.LocalTeamUsagePane.input', 'Input')}
              </th>
              <th className="py-1.5 text-right font-medium">
                {t('auto.components.stats.LocalTeamUsagePane.tools', 'Tool calls')}
              </th>
            </tr>
          </thead>
          <tbody>
            {summary.recent.map((row) => (
              <tr key={`${row.profile}:${row.id}`} className="border-b border-border/30">
                <td className="whitespace-nowrap py-1.5 pr-3">
                  {time.format(new Date(row.startedAt * 1000))}
                </td>
                <td className="py-1.5 pr-3">{row.profile}</td>
                <td className="py-1.5 pr-3 text-muted-foreground">
                  {row.source === 'oneshot'
                    ? t('auto.components.stats.LocalTeamUsagePane.byAgent', 'An agent')
                    : t('auto.components.stats.LocalTeamUsagePane.byYou', 'You')}
                </td>
                <td className="py-1.5 pr-3 text-right">
                  {formatTokens(row.inputTokens, intlLocale)}
                </td>
                <td className="py-1.5 text-right">{row.toolCalls}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** What the pane shows for one read; split out so fixtures can render it without IPC. */
export function LocalTeamUsageView({
  result,
  refreshing,
  onRefresh,
  failed
}: {
  result: LocalTeamUsageResult | null
  refreshing: boolean
  onRefresh: () => void
  failed?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const summary = result?.status === 'ok' ? result.summary : null
  const delegated = summary?.delegated
  const ratio =
    delegated && delegated.returnedTokens > 0
      ? Math.round((delegated.inputTokens + delegated.outputTokens) / delegated.returnedTokens)
      : null
  return (
    <div
      className="space-y-4 rounded-lg border border-border/60 bg-card/30 p-4"
      data-testid="local-team-usage-pane"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-foreground">
            {t('auto.components.stats.LocalTeamUsagePane.title', 'Local team usage')}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {t(
              'auto.components.stats.LocalTeamUsagePane.description',
              'Hermes bots running on your own models. Work an agent handed them is work its paid model did not do.'
            )}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label={t('auto.components.stats.LocalTeamUsagePane.refresh', 'Refresh')}
        >
          <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      {failed ? (
        <p className="text-xs text-destructive">
          {t(
            'auto.components.stats.LocalTeamUsagePane.loadFailed',
            "Couldn't load local team usage. Try refresh."
          )}
        </p>
      ) : null}

      {result?.status === 'not-found' ? (
        <p className="text-sm text-muted-foreground">
          {t(
            'auto.components.stats.LocalTeamUsagePane.notFound',
            'No Hermes sessions found in {{path}}.',
            { path: result.hermesHome }
          )}
        </p>
      ) : null}

      {result?.status === 'ok' && result.failures.length > 0 ? (
        <p className="text-xs text-destructive">
          {t(
            'auto.components.stats.LocalTeamUsagePane.failures',
            "Couldn't read {{count}} Hermes store(s): {{names}}. Their sessions are left out.",
            { count: result.failures.length, names: result.failures.join(', ') }
          )}
        </p>
      ) : null}

      {summary && delegated && !(result?.status === 'ok' && result.databases === 0) ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              label={t(
                'auto.components.stats.LocalTeamUsagePane.saved',
                'Paid-model tokens saved (estimate)'
              )}
              value={formatTokens(delegated.tokensSaved, intlLocale)}
              icon={<PiggyBank className="size-4" />}
            />
            <StatCard
              label={t(
                'auto.components.stats.LocalTeamUsagePane.ratio',
                'Tokens handled locally per token returned'
              )}
              value={ratio === null ? '—' : `${ratio}×`}
              icon={<ArrowLeftRight className="size-4" />}
            />
            <StatCard
              label={t('auto.components.stats.LocalTeamUsagePane.runs', 'Tasks handed to bots')}
              value={String(delegated.sessions)}
              icon={<Bot className="size-4" />}
            />
            <StatCard
              label={t('auto.components.stats.LocalTeamUsagePane.runtime', 'Bot runtime')}
              value={formatHours(delegated.runtimeSeconds)}
              icon={<Clock className="size-4" />}
            />
            <StatCard
              label={t('auto.components.stats.LocalTeamUsagePane.toolCalls', 'Bot tool calls')}
              value={String(delegated.toolCalls)}
              icon={<Wrench className="size-4" />}
            />
            <StatCard
              label={t(
                'auto.components.stats.LocalTeamUsagePane.allTokens',
                'All local input tokens'
              )}
              value={formatTokens(summary.all.inputTokens, intlLocale)}
              icon={<Cpu className="size-4" />}
            />
          </div>

          {summary.byDay.length > 0 ? (
            <UsageDailyTokenChart
              title={t('auto.components.stats.LocalTeamUsagePane.daily', 'Daily usage')}
              description={t(
                'auto.components.stats.LocalTeamUsagePane.dailyDescription',
                'Input and output tokens your local models processed each day.'
              )}
              tokensLabel={t('auto.components.stats.LocalTeamUsagePane.tokens', 'tokens')}
              daily={summary.byDay}
              firstSeriesAt="top"
              total={(entry) => entry.inputTokens + entry.outputTokens}
              series={[
                {
                  key: 'input',
                  label: t('auto.components.stats.LocalTeamUsagePane.seriesInput', 'Input'),
                  value: (entry) => entry.inputTokens,
                  className: 'bg-sky-500/80'
                },
                {
                  key: 'output',
                  label: t('auto.components.stats.LocalTeamUsagePane.seriesOutput', 'Output'),
                  value: (entry) => entry.outputTokens,
                  className: 'bg-emerald-500/80'
                }
              ]}
            />
          ) : null}

          <div className="grid gap-3">
            <LocalTeamBots summary={summary} />
            <LocalTeamRecent summary={summary} />
          </div>

          <p className="px-1 text-xs text-muted-foreground">
            {t(
              'auto.components.stats.LocalTeamUsagePane.method',
              'Savings count every token a handed-over session processed, minus its brief and answer at four characters per token. Each model call re-reads its prompt, so this is generous. Runtime counts only sessions that ended.'
            )}
          </p>
        </>
      ) : null}
    </div>
  )
}

/** Stats tab for Hermes bots on this computer, read from each profile's session store. */
export function LocalTeamUsagePane(): React.JSX.Element {
  const [result, setResult] = useState<LocalTeamUsageResult | null>(null)
  const [refreshing, setRefreshing] = useState(true)
  const [failed, setFailed] = useState(false)
  const read = useCallback(() => {
    setRefreshing(true)
    setFailed(false)
    void window.api.localTeamUsage
      .get()
      .then(setResult)
      .catch(() => setFailed(true))
      .finally(() => setRefreshing(false))
  }, [])
  useEffect(read, [read])
  return (
    <LocalTeamUsageView result={result} refreshing={refreshing} onRefresh={read} failed={failed} />
  )
}
