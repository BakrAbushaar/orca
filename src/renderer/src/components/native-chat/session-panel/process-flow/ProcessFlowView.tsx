import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ProcessFlow, ProcessFlowReveal } from './process-flow-types'
import { ProcessFlowDiagram } from './ProcessFlowDiagram'
import { ScreenAgentToggle } from './ScreenAgentToggle'
import { setProcessFlowEnabled } from './process-flow-enabled'

const REPLAY_STEP_MS = 650
const COLLAPSED_KEY = 'orca.processFlow.collapsed'

/** Replays a flow up to where its work sits now: each step lights in turn, then the live state returns. */
function useReplay(flow: ProcessFlow | undefined): {
  shown: ProcessFlow | undefined
  replay: () => void
} {
  const [at, setAt] = useState<number | null>(null)
  const nowIndex = flow ? flow.steps.findIndex((step) => step.state === 'now') : -1
  const end = nowIndex === -1 ? (flow?.steps.length ?? 1) - 1 : nowIndex
  useEffect(() => {
    if (at === null) {
      return
    }
    if (at >= end) {
      setAt(null)
      return
    }
    const timer = setTimeout(() => setAt(at + 1), REPLAY_STEP_MS)
    return () => clearTimeout(timer)
  }, [at, end])
  if (!flow || at === null) {
    return { shown: flow, replay: () => setAt(0) }
  }
  return {
    shown: {
      ...flow,
      steps: flow.steps.map((step, index) => ({
        ...step,
        state: index < at ? 'done' : index === at ? 'now' : 'next',
        // A warning belongs to where the work really sits, not the steps lit on the way there.
        tone: index === nowIndex ? step.tone : 'live'
      }))
    },
    replay: () => setAt(0)
  }
}

/** The header's right side: the Screen agent switch and the card's own on/off. */
function ProcessFlowSwitches({ on }: { on: boolean }): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex shrink-0 items-center gap-3">
      <ScreenAgentToggle />
      <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
        {t('components.native-chat.sessionPanel.flow.chartSwitch', 'Chart')}
        <Switch
          size="compact"
          checked={on}
          aria-label={t(
            'components.native-chat.sessionPanel.flow.chartSwitchLabel',
            'Show the flow chart'
          )}
          data-process-flow-switch=""
          onCheckedChange={setProcessFlowEnabled}
        />
      </label>
    </div>
  )
}

/** The Flows card switched off: heading and switches only. Nothing behind it polls or animates. */
export function ProcessFlowOffCard(): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      data-process-flow=""
      data-process-flow-off=""
      className="rounded-lg border border-border bg-card"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <p className="flex min-w-0 items-baseline gap-2 text-sm font-medium text-foreground">
          {t('components.native-chat.sessionPanel.flow.heading', 'Flows')}
          <span className="truncate text-xs font-normal text-muted-foreground">
            {t('components.native-chat.sessionPanel.flow.off', 'Off')}
          </span>
        </p>
        <ProcessFlowSwitches on={false} />
      </div>
    </div>
  )
}

/** The Flows card: running flows as chips, the picked one drawn across its machines, and where it is now. */
export function ProcessFlowView({
  flows,
  focusFlowId = null,
  onReveal
}: {
  flows: readonly ProcessFlow[]
  /** The flow of the tab in focus; shown until a chip is picked, and again once focus moves. */
  focusFlowId?: string | null
  onReveal?: (target: ProcessFlowReveal) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  // A pick holds only while focus stays where it was made; switching tabs follows the new tab.
  const [pick, setPick] = useState<{ id: string; focus: string | null } | null>(null)
  const pickedId = pick && pick.focus === focusFlowId ? pick.id : focusFlowId
  const setPickedId = (id: string): void => setPick({ id, focus: focusFlowId })
  // A finished flow drops out; fall back to the first so the diagram never goes blank.
  const picked = flows.find((flow) => flow.id === pickedId) ?? flows[0]
  const { shown, replay } = useReplay(picked)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === '1')
  const toggleCollapsed = (): void => {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? '0' : '1')
    setCollapsed(!collapsed)
  }
  const needsLook = flows.filter((flow) => flow.tone === 'attention').length
  // The newest running step: a subagent's call reads as more current than the Task that spawned it.
  const current = shown?.steps.findLast((step) => step.state === 'now')
  const heading = t('components.native-chat.sessionPanel.flow.heading', 'Flows')
  // The card stays when nothing runs so its switches are always reachable.
  return (
    <div data-process-flow="" className="rounded-lg border border-border bg-card">
      <div
        className={cn(
          'flex items-center justify-between gap-2 px-3 pt-2 pb-1.5',
          (collapsed || !picked) && 'pb-2'
        )}
      >
        <button
          type="button"
          aria-expanded={!collapsed}
          data-process-flow-collapse=""
          onClick={toggleCollapsed}
          className="-ml-1 inline-flex min-w-0 items-center gap-1 rounded-md px-1 text-sm font-medium text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronDown
            aria-hidden="true"
            className={cn('size-3.5 shrink-0 transition-transform', collapsed && '-rotate-90')}
          />
          {heading}
          <span className="ml-1 truncate text-xs font-normal tabular-nums text-muted-foreground">
            {t(
              'components.native-chat.sessionPanel.flow.counts',
              '{{running}} running · {{needsLook}} need a look',
              { running: flows.length, needsLook }
            )}
          </span>
        </button>
        <ProcessFlowSwitches on />
      </div>
      {collapsed || !picked || !shown ? null : (
        <ProcessFlowBody
          flows={flows}
          picked={picked}
          shown={shown}
          current={current}
          onPick={(id) => {
            setPickedId(id)
            replay()
          }}
          onReplay={replay}
          onReveal={onReveal}
        />
      )}
    </div>
  )
}

/** Chips, the picked flow's diagram and where it is now. */
function ProcessFlowBody({
  flows,
  picked,
  shown,
  current,
  onPick,
  onReplay,
  onReveal
}: {
  flows: readonly ProcessFlow[]
  picked: ProcessFlow
  shown: ProcessFlow
  current: ProcessFlow['steps'][number] | undefined
  onPick: (id: string) => void
  onReplay: () => void
  onReveal?: (target: ProcessFlowReveal) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <div
        role="tablist"
        aria-label={t('components.native-chat.sessionPanel.flow.flows', 'Running flows')}
        className="flex flex-wrap gap-1.5 px-3 pb-2.5"
      >
        {flows.map((flow) => {
          const isPicked = flow.id === picked.id
          return (
            <button
              key={flow.id}
              type="button"
              role="tab"
              aria-selected={isPicked}
              data-current={isPicked ? 'true' : undefined}
              onClick={() => onPick(flow.id)}
              className={cn(
                'inline-flex h-5 max-w-[11rem] items-center gap-1.5 rounded-full border px-2 text-2xs outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring',
                isPicked
                  ? 'border-foreground/70 text-foreground'
                  : 'border-border text-muted-foreground'
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'size-1.5 shrink-0 rounded-full',
                  flow.tone === 'attention' ? 'bg-process-flow-attention' : 'bg-process-flow-live'
                )}
              />
              <span className="truncate">{flow.label}</span>
            </button>
          )
        })}
      </div>
      <div className="px-3">
        <ProcessFlowDiagram key={picked.id} flow={shown} onReveal={onReveal} />
      </div>
      <div className="flex items-center justify-between gap-2 px-3 pt-2 pb-2.5">
        <p data-process-flow-status="" className="min-w-0 truncate text-xs text-muted-foreground">
          {current
            ? t('components.native-chat.sessionPanel.flow.now', 'Now: {{step}}', {
                step: current.detail ? `${current.title} · ${current.detail}` : current.title
              })
            : t('components.native-chat.sessionPanel.flow.finished', 'Finished')}
        </p>
        <Button type="button" variant="outline" size="xs" className="shrink-0" onClick={onReplay}>
          {t('components.native-chat.sessionPanel.flow.replay', 'Replay')}
        </Button>
      </div>
    </>
  )
}
