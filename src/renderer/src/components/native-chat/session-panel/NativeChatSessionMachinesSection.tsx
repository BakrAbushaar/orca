import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import type {
  ProcessMapItem,
  ProcessMapMachine
} from '../../../../../shared/process-map/process-map-types'
import { useProcessMap } from './use-process-map'

function StateDot({ state }: { state: 'up' | 'down' | 'unknown' }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'size-1.5 shrink-0 rounded-full',
        state === 'up'
          ? 'bg-process-flow-live'
          : state === 'down'
            ? 'bg-process-flow-attention'
            : 'bg-muted-foreground/40'
      )}
    />
  )
}

function machineState(machine: ProcessMapMachine): 'up' | 'down' | 'unknown' {
  return machine.reachable === null ? 'unknown' : machine.reachable ? 'up' : 'down'
}

function useMachineSummary(): (machine: ProcessMapMachine) => string {
  const t = useTranslate()
  return (machine) => {
    if (machine.reachable === false) {
      return t('components.native-chat.sessionPanel.machines.unreachable', 'Not reachable')
    }
    const parts: string[] = []
    if (machine.modelServer) {
      parts.push(
        machine.modelServer.loadedModel ??
          t('components.native-chat.sessionPanel.machines.noModel', 'no model loaded')
      )
    }
    const guests = machine.items.filter((item) => item.kind === 'vm' || item.kind === 'container')
    if (guests.length > 0) {
      parts.push(
        t('components.native-chat.sessionPanel.machines.vms', '{{up}} of {{count}} VMs running', {
          up: guests.filter((item) => item.state === 'up').length,
          count: guests.length
        })
      )
    }
    const services = machine.items.filter(
      (item) => item.kind === 'service' || item.kind === 'endpoint'
    )
    if (services.length > 0) {
      // Name what is down; when nothing is, say all of the configured services answer.
      const down = services.filter((item) => item.state !== 'up')
      parts.push(
        down.length === 0
          ? t(
              'components.native-chat.sessionPanel.machines.allServices',
              'all {{count}} services running',
              {
                count: services.length
              }
            )
          : t('components.native-chat.sessionPanel.machines.servicesDown', '{{names}} down', {
              names: down.map((item) => item.label).join(', ')
            })
      )
    }
    return parts.join(' · ')
  }
}

function ItemRow({ item }: { item: ProcessMapItem }): React.JSX.Element {
  return (
    <li className="flex min-w-0 items-center gap-2">
      <StateDot state={item.state} />
      <span className="min-w-0 flex-1 truncate text-foreground">{item.label}</span>
      {item.detail ? (
        <span className="shrink-0 truncate font-mono text-muted-foreground">{item.detail}</span>
      ) : null}
    </li>
  )
}

function MachineRow({
  machine,
  summary
}: {
  machine: ProcessMapMachine
  summary: string
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <HoverCard openDelay={150} closeDelay={60}>
      <HoverCardTrigger asChild>
        <li
          tabIndex={0}
          data-native-chat-session-machine=""
          className="flex min-w-0 items-start gap-2 rounded-sm px-1 py-1 text-xs outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex h-4 items-center">
            <StateDot state={machineState(machine)} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-foreground">{machine.label}</span>
            {summary ? (
              <span className="block truncate text-muted-foreground">{summary}</span>
            ) : null}
          </span>
        </li>
      </HoverCardTrigger>
      <HoverCardContent variant="row-details" side="left" align="start">
        <div className="space-y-1.5">
          <p className="font-medium text-foreground">{machine.label}</p>
          {machine.sshNames.length > 0 ? (
            <p className="font-mono text-muted-foreground">ssh {machine.sshNames.join(' · ')}</p>
          ) : null}
          {machine.modelServer ? (
            <p className="text-muted-foreground">
              {t('components.native-chat.sessionPanel.machines.model', 'Model: {{model}}', {
                model:
                  machine.modelServer.loadedModel ??
                  t('components.native-chat.sessionPanel.machines.noModel', 'no model loaded')
              })}
            </p>
          ) : null}
          {machine.items.length > 0 ? (
            <ul className="space-y-0.5">
              {machine.items.map((item) => (
                <ItemRow key={`${item.kind}:${item.id}`} item={item} />
              ))}
            </ul>
          ) : null}
          {machine.error ? <p className="text-process-flow-attention">{machine.error}</p> : null}
        </div>
      </HoverCardContent>
    </HoverCard>
  )
}

/** The machines in ~/.orca/process-map.json: reachable or not, what they serve and run. */
export function NativeChatSessionMachinesSection(): React.JSX.Element | null {
  const t = useTranslate()
  const map = useProcessMap()
  const summarize = useMachineSummary()
  if (!map) {
    return null
  }
  const reachable = map.machines.filter((machine) => machine.reachable).length
  return (
    <section data-native-chat-session-machines="" className="space-y-1.5 px-3 py-2.5">
      <h3 className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium text-foreground">
          {t('components.native-chat.sessionPanel.machines.title', 'Machines')}
        </span>
        {map.configured ? (
          <span className="text-xs tabular-nums text-muted-foreground">
            {t(
              'components.native-chat.sessionPanel.machines.reachable',
              '{{up}} of {{count}} reachable',
              { up: reachable, count: map.machines.length }
            )}
          </span>
        ) : null}
      </h3>
      {map.configured ? (
        <ul className="-mx-1">
          {map.machines.map((machine) => (
            <MachineRow key={machine.id} machine={machine} summary={summarize(machine)} />
          ))}
        </ul>
      ) : (
        <div className="space-y-1 text-xs text-muted-foreground">
          <p>
            {map.configError
              ? t(
                  'components.native-chat.sessionPanel.machines.invalid',
                  'The machine list has an error: {{error}}',
                  { error: map.configError }
                )
              : t(
                  'components.native-chat.sessionPanel.machines.empty',
                  'List your machines in this file to see their state here.'
                )}
          </p>
          <button
            type="button"
            className="max-w-full truncate rounded-sm font-mono text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            title={map.configPath}
            onClick={() => {
              if (map.configError) {
                void window.api.shell.openPath(map.configPath, LOCAL_EXECUTION_HOST_ID)
              } else {
                void navigator.clipboard.writeText(map.configPath)
              }
            }}
          >
            {map.configPath}
          </button>
        </div>
      )}
    </section>
  )
}
