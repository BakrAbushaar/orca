import type { LocalTeamSessionRow } from '../../../../../../shared/local-team-usage/local-team-usage-types'
import { formatCompactTokens, formatSessionElapsed } from '../session-panel-format'
import type { ProcessFlowInput, ProcessFlowStep } from './process-flow-types'

// A bot task this long is past every brief we send; worth a look rather than more waiting.
const BOT_SLOW_MS = 20 * 60 * 1000

export function isSlowBotRun(run: LocalTeamSessionRow, now: number): boolean {
  return now - run.startedAt * 1000 > BOT_SLOW_MS
}

/** A local bot task as two steps: Hermes on this computer, then the model it waits on. */
export function botSteps(run: LocalTeamSessionRow, input: ProcessFlowInput): ProcessFlowStep[] {
  const { t, now } = input
  const attention = isSlowBotRun(run, now)
  const tone = attention ? 'attention' : 'live'
  const elapsed = formatSessionElapsed(now - run.startedAt * 1000)
  const tokens = formatCompactTokens(run.inputTokens + run.outputTokens)
  return [
    {
      id: `${run.id}:bot`,
      column: 'here',
      title: run.profile,
      detail: t(
        'components.native-chat.sessionPanel.flow.botCalls',
        'Hermes · {{count}} tool calls',
        {
          count: run.toolCalls
        }
      ),
      state: 'done',
      tone,
      facts: [
        [t('components.native-chat.sessionPanel.flow.profile', 'Profile'), run.profile],
        [t('components.native-chat.sessionPanel.flow.session', 'Session'), run.id.slice(0, 14)],
        [t('components.native-chat.sessionPanel.flow.running', 'Running'), elapsed]
      ]
    },
    {
      id: `${run.id}:model`,
      column: 'models',
      title:
        run.model && run.model !== 'current'
          ? run.model
          : (input.loadedModel ??
            t('components.native-chat.sessionPanel.flow.loadedModel', 'Loaded model')),
      detail: t(
        'components.native-chat.sessionPanel.flow.tokensSoFar',
        '{{tokens}} tokens so far',
        {
          tokens
        }
      ),
      state: 'now',
      tone,
      hop: 'HTTP',
      facts: [
        [
          t('components.native-chat.sessionPanel.flow.tokensIn', 'Tokens in'),
          formatCompactTokens(run.inputTokens)
        ],
        [
          t('components.native-chat.sessionPanel.flow.tokensOut', 'Tokens out'),
          formatCompactTokens(run.outputTokens)
        ],
        [
          t('components.native-chat.sessionPanel.flow.toolCalls', 'Tool calls'),
          String(run.toolCalls)
        ]
      ],
      note: attention
        ? t(
            'components.native-chat.sessionPanel.flow.botSlow',
            'Running for {{elapsed}} with {{tokens}} tokens and no answer yet.',
            { elapsed, tokens }
          )
        : undefined
    }
  ]
}
