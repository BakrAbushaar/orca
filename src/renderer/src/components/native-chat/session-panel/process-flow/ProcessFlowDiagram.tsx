import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'
import type {
  ProcessFlow,
  ProcessFlowColumnId,
  ProcessFlowReveal,
  ProcessFlowStep
} from './process-flow-types'

const HEADER = 22
const ROW = 50
const STEP_HEIGHT = 36
const GUTTER_PX = 6

type Placed = { step: ProcessFlowStep; x: number; y: number }

/** A hop between machines names its link; steps on one machine need no label. */
function hopLabel(from: ProcessFlowColumnId, to: ProcessFlowColumnId): string | null {
  if (from === to) {
    return null
  }
  const pair = [from, to]
  if (pair.includes('cloud')) {
    return 'API'
  }
  if (pair.includes('models')) {
    return 'HTTP'
  }
  return pair.some((column) => column.startsWith('host:')) ? 'SSH' : null
}

function StepDetails({ step, machine }: { step: ProcessFlowStep; machine: string }) {
  const t = useTranslate()
  const state =
    step.state === 'done'
      ? t('components.native-chat.sessionPanel.flow.stateDone', 'Passed')
      : step.state === 'now'
        ? step.tone === 'attention'
          ? t('components.native-chat.sessionPanel.flow.stateAttention', 'Here now · needs a look')
          : t('components.native-chat.sessionPanel.flow.stateNow', 'Here now')
        : t('components.native-chat.sessionPanel.flow.stateNext', 'Not reached yet')
  return (
    <div className="space-y-1.5">
      <div>
        <p className="font-medium text-foreground">{step.title}</p>
        {step.detail ? <p className="text-muted-foreground">{step.detail}</p> : null}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt className="text-muted-foreground">
          {t('components.native-chat.sessionPanel.flow.machine', 'Machine')}
        </dt>
        <dd className="text-foreground">{machine}</dd>
        <dt className="text-muted-foreground">
          {t('components.native-chat.sessionPanel.flow.state', 'State')}
        </dt>
        <dd className="text-foreground">{state}</dd>
        {step.facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-mono text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      {step.note ? <p className="text-process-flow-attention">{step.note}</p> : null}
    </div>
  )
}

/** Claude Code's working spark, in the step's tone. */
export function ProcessFlowSpark({ tone }: { tone: ProcessFlowStep['tone'] }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'process-flow-spark inline-block w-2.5 shrink-0 text-center leading-none',
        tone === 'attention' ? 'text-process-flow-attention' : 'text-process-flow-live'
      )}
    />
  )
}

/** One flow drawn down the machines it crosses: passed steps settle, the current one glows. */
export function ProcessFlowDiagram({
  flow,
  onReveal
}: {
  flow: ProcessFlow
  onReveal?: (target: ProcessFlowReveal) => void
}): React.JSX.Element {
  const columnCount = flow.columns.length
  const width = 100 / columnCount
  const centerOf = (column: ProcessFlowColumnId): number =>
    (flow.columns.findIndex((entry) => entry.id === column) + 0.5) * width
  const labelOf = (column: ProcessFlowColumnId): string =>
    flow.columns.find((entry) => entry.id === column)?.label ?? column
  const placed: Placed[] = flow.steps.map((step, index) => ({
    step,
    x: centerOf(step.column),
    y: HEADER + index * ROW
  }))
  const height = HEADER + flow.steps.length * ROW - (ROW - STEP_HEIGHT)
  const target = flow.reveal
  const reveal = target && onReveal ? () => onReveal(target) : undefined

  return (
    <div
      data-process-flow-diagram=""
      className="relative w-full"
      style={{ height: `${height}px` }}
      role="list"
      aria-label={flow.label}
    >
      {flow.columns.map((column) => (
        <div
          key={column.id}
          className="absolute top-0 truncate text-center text-3xs font-semibold uppercase tracking-wider text-muted-foreground"
          style={{ left: `${centerOf(column.id) - width / 2}%`, width: `${width}%` }}
        >
          {column.label}
        </div>
      ))}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        viewBox={`0 0 100 ${height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {flow.columns.map((column) => (
          <line
            key={column.id}
            x1={centerOf(column.id)}
            x2={centerOf(column.id)}
            y1={HEADER - 4}
            y2={height}
            className="stroke-border"
            strokeDasharray="2 5"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {placed.slice(1).map((to, index) => {
          const from = placed[index]!
          const y1 = from.y + STEP_HEIGHT
          const y2 = to.y
          const bend = (y2 - y1) / 2
          const d =
            from.x === to.x
              ? `M${from.x} ${y1} L${to.x} ${y2}`
              : `M${from.x} ${y1} C${from.x} ${y1 + bend} ${to.x} ${y2 - bend} ${to.x} ${y2}`
          // An edge takes the state of the step it leads into.
          const state = to.step.state
          return (
            <path
              key={to.step.id}
              d={d}
              data-state={state}
              className={cn(
                'process-flow-edge fill-none transition-[stroke,opacity] duration-400',
                state === 'next'
                  ? 'stroke-border'
                  : to.step.tone === 'attention'
                    ? 'stroke-process-flow-attention'
                    : 'stroke-process-flow-live',
                state === 'done' && 'opacity-50'
              )}
              strokeWidth={1.25}
              vectorEffect="non-scaling-stroke"
            />
          )
        })}
      </svg>
      {placed.slice(1).map((to, index) => {
        const from = placed[index]!
        const label = hopLabel(from.step.column, to.step.column)
        if (!label) {
          return null
        }
        return (
          <span
            key={`hop:${to.step.id}`}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-sm bg-card px-1 font-mono text-3xs text-muted-foreground"
            style={{
              left: `${(from.x + to.x) / 2}%`,
              top: `${(from.y + STEP_HEIGHT + to.y) / 2}px`
            }}
          >
            {label}
          </span>
        )
      })}
      {placed.map(({ step, x, y }) => (
        <HoverCard key={step.id} openDelay={150} closeDelay={60}>
          <HoverCardTrigger asChild>
            <button
              type="button"
              role="listitem"
              data-state={step.state}
              data-tone={step.tone}
              // Not `disabled`: a disabled button gets no pointer events, so its details would never open.
              aria-disabled={!reveal}
              onClick={reveal}
              className={cn(
                'process-flow-step absolute flex flex-col justify-center rounded-md border border-border bg-card px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-default',
                step.state === 'next' && 'opacity-45',
                reveal && 'hover:bg-accent'
              )}
              style={{
                left: `calc(${x - width / 2}% + ${GUTTER_PX / 2}px)`,
                width: `calc(${width}% - ${GUTTER_PX}px)`,
                top: `${y}px`,
                height: `${STEP_HEIGHT}px`
              }}
            >
              <span className="flex min-w-0 items-center gap-1 text-2xs font-medium leading-4 text-foreground">
                {step.state === 'now' ? <ProcessFlowSpark tone={step.tone} /> : null}
                <span className="truncate">{step.title}</span>
              </span>
              {step.detail ? (
                <span className="truncate text-3xs leading-3.5 text-muted-foreground">
                  {step.detail}
                </span>
              ) : null}
            </button>
          </HoverCardTrigger>
          <HoverCardContent variant="row-details" side="left" align="start">
            <StepDetails step={step} machine={labelOf(step.column)} />
          </HoverCardContent>
        </HoverCard>
      ))}
    </div>
  )
}
