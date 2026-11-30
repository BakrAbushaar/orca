import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ProcessFlow, ProcessFlowReveal } from './process-flow-types'
import { ProcessFlowDiagram, ProcessFlowSpark } from './ProcessFlowDiagram'

/** The running flows as chips, and the picked one drawn across its machines. */
export function ProcessFlowView({
  flows,
  onReveal
}: {
  flows: readonly ProcessFlow[]
  onReveal?: (target: ProcessFlowReveal) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const [pickedId, setPickedId] = useState<string | null>(null)
  if (flows.length === 0) {
    return null
  }
  // A finished flow drops out; fall back to the first so the diagram never goes blank.
  const picked = flows.find((flow) => flow.id === pickedId) ?? flows[0]!
  const current = picked.steps.find((step) => step.state === 'now')
  return (
    <div data-process-flow="" className="space-y-2">
      {flows.length > 1 ? (
        <div
          role="tablist"
          aria-label={t('components.native-chat.sessionPanel.flow.flows', 'Running flows')}
          className="flex flex-wrap gap-1"
        >
          {flows.map((flow) => {
            const current = flow.id === picked.id
            return (
              <button
                key={flow.id}
                type="button"
                role="tab"
                aria-selected={current}
                data-current={current ? 'true' : undefined}
                onClick={() => setPickedId(flow.id)}
                className={cn(
                  'inline-flex h-5 max-w-[11rem] items-center gap-1.5 rounded-full border border-border px-2 text-2xs text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring',
                  current && 'bg-accent text-accent-foreground'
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
      ) : null}
      <ProcessFlowDiagram key={picked.id} flow={picked} onReveal={onReveal} />
      {current ? (
        <p
          data-process-flow-status=""
          aria-live="polite"
          className="flex min-w-0 items-center gap-1.5 text-2xs text-muted-foreground"
        >
          <ProcessFlowSpark tone={current.tone} />
          <span className="shrink-0 text-foreground">{current.title}</span>
          {current.detail ? <span className="min-w-0 truncate">· {current.detail}</span> : null}
        </p>
      ) : null}
    </div>
  )
}
