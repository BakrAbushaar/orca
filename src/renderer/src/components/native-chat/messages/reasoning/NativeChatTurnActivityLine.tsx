import {
  NativeChatHeldTextSessionContext,
  NativeChatReplyRevealsContext,
  NativeChatSaveFallbackContext,
  useNativeChatHeldReveals
} from '../../markdown/native-chat-reply-reveals'
import type { NativeChatTranscriptRowContext } from '../rows/NativeChatTranscriptRow'
import { useId } from 'react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { NativeChatLiveLine } from '../../../../../../shared/native-chat/transcript/row-content/native-chat-live-line'
import { nativeChatReasoningDisclosureKey } from '../../../../../../shared/native-chat/transcript/row-content/native-chat-reasoning-row'
import {
  describeNativeChatActiveTurnLabel,
  type NativeChatActiveTurnLabel
} from '../../../../../../shared/native-chat/transcript/turns/native-chat-turn-status'
import {
  NativeChatReasoningBody,
  NativeChatReasoningChevron
} from './NativeChatReasoningDisclosure'
import { useNativeChatDisclosure } from '../disclosure/native-chat-disclosure-store'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useNow } from '@/lib/window-activity/use-now'
import {
  formatNativeChatDuration,
  nativeChatElapsedSeconds
} from '../../../../../../shared/native-chat/transcript/turns/native-chat-turn-status'
import type { NativeChatLiveTail } from './use-native-chat-live-tail'
import type { NativeChatActiveToolDescriptor } from '../../../../../../shared/native-chat/tools/native-chat-tool-activity'

/** The running call as the tail line says it: the command for shells, else the tool and its subject. */
function liveToolLabel(tool: NativeChatActiveToolDescriptor, t: Translate = translate): string {
  switch (tool.key) {
    case 'runningPreview':
      return t('components.native-chat.liveTool.runningPreview', 'Running {{preview}}', {
        preview: tool.preview
      })
    case 'described':
      return tool.preview
    case 'runningCommand':
      return t('components.native-chat.liveTool.runningCommand', 'Running a command')
    case 'runningNamedPreview':
      return t('components.native-chat.liveTool.runningNamedPreview', '{{tool}} {{preview}}', {
        tool: tool.toolName,
        preview: tool.preview
      })
    case 'runningNamed':
      return t('components.native-chat.liveTool.runningNamed', 'Using {{tool}}', {
        tool: tool.toolName
      })
  }
}

// Literal keys with literal fallbacks: a dynamic key registers no catalog reference.
function statusLabel(
  key: Extract<NativeChatActiveTurnLabel, { source: 'status' }>['key'],
  t: Translate = translate
): string {
  switch (key) {
    case 'thinking':
      return t('components.native-chat.status.thinking', 'Thinking')
    case 'stopping':
      return t('components.native-chat.status.stopping', 'Stopping…')
    case 'working':
      return t('components.native-chat.status.working', 'Working…')
  }
}

/**
 * The live tail: what the turn is doing now and for how long. Stop, then the provider's own
 * activity, then the running tool call, then Thinking/Working; the turn's clock ticks beside it
 * so it stays in view after the turn bar scrolls away. Also discloses open reasoning.
 */
export function NativeChatTurnActivityLine({
  line,
  context,
  tail
}: {
  line: NativeChatLiveLine
  /** The transcript's, so reasoning held while the window was hidden is drawn at once too. */
  context?: Pick<NativeChatTranscriptRowContext, 'heldTextSession' | 'savesAsRepliesGrow'>
  /** The turn's clock and running calls; without it the line reads as upstream's did. */
  tail?: NativeChatLiveTail
}): React.JSX.Element {
  const t = useTranslate()
  const startedAt = tail?.startedAt ?? null
  const liveTool = tail?.liveTool ?? null
  const resolved = describeNativeChatActiveTurnLabel(line)
  const toolNow = !line.stopping && resolved.source === 'status' && liveTool ? liveTool : null
  const label = toolNow
    ? liveToolLabel(toolNow.latest, t)
    : resolved.source === 'activity'
      ? resolved.text
      : resolved.source === 'waiting'
        ? t('components.native-chat.status.waitingFor', 'Waiting for {{agent}}…', {
            agent: resolved.agentName
          })
        : statusLabel(resolved.key, t)
  const now = useNow(1_000, startedAt !== null)
  const elapsed =
    startedAt !== null
      ? formatNativeChatDuration(nativeChatElapsedSeconds(startedAt, now, now))
      : null
  const { reasoning } = line
  // The finished row reads this key too, so a block opened here lands open once it ends.
  const disclosureKey = reasoning
    ? nativeChatReasoningDisclosureKey(reasoning.message.id)
    : undefined
  const disclosure = useNativeChatDisclosure(disclosureKey, false)
  const open = reasoning !== null && disclosure.open
  const labelId = useId()
  // The body unmounts when collapsed; this line outlives it, so its reveal resumes on reopening.
  const heldReveals = useNativeChatHeldReveals(disclosureKey)

  return (
    <Collapsible open={open} onOpenChange={disclosure.setOpen}>
      {/* Keep one live region so label changes announce; overlay its trigger and place reasoning outside it. */}
      <div
        className="group/reasoning relative flex min-h-6 items-center gap-1.5 text-sm leading-relaxed text-chat-foreground-faint"
        data-native-chat-turn-activity="true"
        data-state={open ? 'open' : 'closed'}
        aria-live="polite"
        aria-atomic="true"
      >
        <LoadingSpinner className="size-4 shrink-0" />
        {/* Stepped shimmer caps repaints; reduced motion turns it off (text-shimmer.css). */}
        <span
          id={labelId}
          className="min-w-0 truncate text-chat-foreground shimmer shimmer-steps-24 shimmer-duration-2400"
        >
          {label}
        </span>
        {toolNow && toolNow.running > 1 ? (
          <span className="shrink-0 text-xs tabular-nums">
            {t('components.native-chat.liveTool.more', '+{{count}} more', {
              count: toolNow.running - 1
            })}
          </span>
        ) : null}
        {elapsed ? (
          <span
            data-native-chat-turn-clock=""
            className="shrink-0 text-xs tabular-nums"
            aria-hidden="true"
          >
            · {elapsed}
          </span>
        ) : null}
        {reasoning ? (
          <>
            <NativeChatReasoningChevron />
            <CollapsibleTrigger asChild>
              <button
                type="button"
                aria-labelledby={labelId}
                className="absolute inset-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              />
            </CollapsibleTrigger>
          </>
        ) : null}
      </div>
      {reasoning ? (
        <CollapsibleContent>
          <NativeChatReplyRevealsContext.Provider value={heldReveals}>
            <NativeChatHeldTextSessionContext.Provider value={context?.heldTextSession}>
              <NativeChatSaveFallbackContext.Provider value={context?.savesAsRepliesGrow ?? false}>
                <NativeChatReasoningBody
                  rowKey={disclosureKey}
                  markdown={reasoning.markdown}
                  streaming
                  savedRevision={reasoning.message.journalRevision}
                />
              </NativeChatSaveFallbackContext.Provider>
            </NativeChatHeldTextSessionContext.Provider>
          </NativeChatReplyRevealsContext.Provider>
        </CollapsibleContent>
      ) : null}
    </Collapsible>
  )
}
