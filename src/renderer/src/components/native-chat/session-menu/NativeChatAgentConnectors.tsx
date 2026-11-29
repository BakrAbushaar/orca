import { useEffect, useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useNow } from '@/lib/window-activity/use-now'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import type { HermesConnectorsResult } from '../../../../../shared/hermes/hermes-connectors-types'
import {
  summarizeConnectorActivity,
  type ConnectorActivityEntry
} from '../../../../../shared/native-chat/connector-activity/native-chat-connector-activity'
import { useNativeChatToolCalls } from '../session-panel/native-chat-session-tool-calls'
import { formatSessionElapsed } from '../session-panel/session-panel-format'

const CONFIG_REFRESH_MS = 60_000
type HermesConnectors = Extract<HermesConnectorsResult, { status: 'ok' }>

/** The Hermes profile's own MCP servers and the user's SSH hosts, re-read every minute while shown. */
function useHermesConnectors(): HermesConnectors | null {
  const [result, setResult] = useState<HermesConnectors | null>(null)
  useEffect(() => {
    // The web client's api has no Hermes bridge.
    const api: typeof window.api.hermesConnectors | undefined = window.api.hermesConnectors
    if (!api) {
      return
    }
    let disposed = false
    const read = (): void => {
      void api
        .get()
        .then((next) => {
          if (!disposed) {
            setResult(next.status === 'ok' ? next : null)
          }
        })
        .catch(() => undefined)
    }
    read()
    const stop = installWindowVisibilityInterval({
      run: read,
      intervalMs: CONFIG_REFRESH_MS,
      slowWhileUnfocused: true
    })
    return () => {
      disposed = true
      stop()
    }
  }, [])
  return result
}

function UseDot({ used, running, off }: { used: boolean; running: boolean; off?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'mt-1.5 size-1.5 shrink-0 rounded-full',
        running
          ? 'animate-pulse bg-primary'
          : used
            ? 'bg-emerald-500'
            : off
              ? 'border border-muted-foreground/50'
              : 'bg-muted-foreground/40'
      )}
    />
  )
}

function UsageNote({
  entry,
  now
}: {
  entry: ConnectorActivityEntry | undefined
  now: number
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!entry) {
    return null
  }
  return (
    <span className="shrink-0 tabular-nums text-muted-foreground">
      {entry.running
        ? t('components.native-chat.sessionMenu.connectorRunning', 'running now')
        : t('components.native-chat.sessionMenu.connectorUsed', '{{count}}× · {{ago}} ago', {
            count: entry.count,
            ago: formatSessionElapsed(now - entry.lastAt)
          })}
      {entry.failed > 0 ? (
        <span className="text-destructive">
          {' · '}
          {t('components.native-chat.sessionMenu.connectorFailed', '{{count}} failed', {
            count: entry.failed
          })}
        </span>
      ) : null}
    </span>
  )
}

function Row({
  name,
  meta,
  title,
  entry,
  off,
  now
}: {
  name: string
  meta?: string
  title?: string
  entry: ConnectorActivityEntry | undefined
  off?: boolean
  now: number
}): React.JSX.Element {
  return (
    <li className="flex min-w-0 items-start gap-2 text-xs" title={title}>
      <UseDot used={!!entry} running={entry?.running === true} off={off} />
      <span className="min-w-0 flex-1 truncate">
        <span className={cn('font-mono', off ? 'text-muted-foreground' : 'text-foreground')}>
          {name}
        </span>
        {meta ? <span className="text-muted-foreground"> · {meta}</span> : null}
      </span>
      <UsageNote entry={entry} now={now} />
    </li>
  )
}

function SubHeading({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <p className="mt-2 text-2xs uppercase tracking-wide text-muted-foreground">{children}</p>
}

/**
 * Connectors for an agent whose MCP servers Orca doesn't manage: for Hermes, its profile's own
 * `mcp_servers`; for every agent, the MCP servers and SSH hosts this chat's tool calls reached.
 * `sshOnly` shows just the SSH part, under Orca's own MCP list.
 */
export function NativeChatAgentConnectors({
  sessionId,
  agent,
  sshOnly = false
}: {
  sessionId: string
  agent: string | undefined
  sshOnly?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const hermes = agent === 'hermes'
  const config = useHermesConnectors()
  const toolCalls = useNativeChatToolCalls(sessionId)
  const configured = useMemo(() => (hermes && config ? config.mcpServers : []), [hermes, config])
  const activity = useMemo(
    () =>
      summarizeConnectorActivity(
        toolCalls,
        configured.map((server) => server.name)
      ),
    [toolCalls, configured]
  )
  const busy = activity.mcp.some((e) => e.running) || activity.ssh.some((e) => e.running)
  const now = useNow(busy ? 1_000 : 30_000)

  const mcpUsed = new Map(activity.mcp.map((entry) => [entry.name, entry]))
  const sshUsed = new Map(activity.ssh.map((entry) => [entry.name, entry]))
  const knownHosts = config?.sshHosts ?? []
  const extraServers = activity.mcp.filter(
    (entry) => !configured.some((server) => server.name === entry.name)
  )
  const idleHosts = knownHosts.filter((host) => !sshUsed.has(host.alias))
  const hostOf = (alias: string) => knownHosts.find((host) => host.alias === alias)

  const showMcp = !sshOnly && (configured.length > 0 || extraServers.length > 0)
  if (sshOnly && activity.ssh.length === 0) {
    return null
  }
  return (
    <div data-native-chat-agent-connectors="">
      {!sshOnly && hermes && config ? (
        <p className="mt-0.5 truncate text-xs text-muted-foreground" title={config.configPath}>
          {t('components.native-chat.sessionMenu.hermesProfile', 'Hermes profile: {{profile}}', {
            profile: config.profile
          })}
        </p>
      ) : null}
      {showMcp ? (
        <>
          <SubHeading>
            {t('components.native-chat.sessionMenu.mcpServers', 'MCP servers')}
          </SubHeading>
          <ul className="mt-1 space-y-1">
            {configured.map((server) => (
              <Row
                key={server.name}
                name={server.name}
                meta={
                  !server.enabled
                    ? t('components.native-chat.sessionMenu.connectorOff', 'off')
                    : server.viaSsh
                      ? t('components.native-chat.sessionMenu.viaSsh', 'via ssh {{host}}', {
                          host: server.viaSsh
                        })
                      : server.transport === 'http'
                        ? 'http'
                        : server.detail.split(' ')[0]
                }
                title={
                  mcpUsed.get(server.name)
                    ? `${server.detail}\n${t('components.native-chat.sessionMenu.lastTool', 'Last: {{tool}}', { tool: mcpUsed.get(server.name)!.last })}`
                    : server.detail
                }
                entry={mcpUsed.get(server.name)}
                off={!server.enabled}
                now={now}
              />
            ))}
            {extraServers.map((entry) => (
              <Row
                key={entry.name}
                name={entry.name}
                title={t('components.native-chat.sessionMenu.lastTool', 'Last: {{tool}}', {
                  tool: entry.last
                })}
                entry={entry}
                now={now}
              />
            ))}
          </ul>
        </>
      ) : null}
      <SubHeading>{t('components.native-chat.sessionMenu.sshHosts', 'SSH')}</SubHeading>
      {activity.ssh.length > 0 ? (
        <ul className="mt-1 space-y-1">
          {activity.ssh.map((entry) => {
            const host = hostOf(entry.name)
            return (
              <Row
                key={entry.name}
                name={entry.name}
                {...(host?.hostName ? { meta: host.hostName } : {})}
                title={entry.last}
                entry={entry}
                now={now}
              />
            )
          })}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">
          {t('components.native-chat.sessionMenu.noSsh', 'No SSH in this chat yet.')}
        </p>
      )}
      {!sshOnly && idleHosts.length > 0 ? (
        <p
          className="mt-1 truncate text-xs text-muted-foreground"
          title={idleHosts
            .map((host) => (host.hostName ? `${host.alias} (${host.hostName})` : host.alias))
            .join('\n')}
        >
          {t('components.native-chat.sessionMenu.sshReachable', 'Also reachable: {{hosts}}', {
            hosts: idleHosts.map((host) => host.alias).join(', ')
          })}
        </p>
      ) : null}
    </div>
  )
}
