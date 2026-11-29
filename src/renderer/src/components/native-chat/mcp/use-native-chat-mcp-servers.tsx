import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type {
  AgentSessionMcpOperation,
  AgentSessionMcpResult
} from '../../../../../shared/agent-session/options/protocol/agent-session-mcp'
import { createAgentSessionMcpPanelHook } from '../../../../../shared/agent-session/view/use-agent-session-mcp-panel'
import {
  uncheckedOrcaMcpServerIds,
  withOrcaMcpProblems
} from '../../../../../shared/agent-session/view/agent-session-mcp-server-presentation'
import { MCP_SERVERS_RUNTIME_CAPABILITY } from '../../../../../shared/mcp-servers/mcp-servers'
import { useStructuredAgentSessionHostCapability } from '@/runtime/native-chat/host-capabilities/structured-agent-session-host-capability'
import { openMcpServersSettings } from '@/components/settings/navigation/open-mcp-servers-settings'
import { useSettingsHostLabel } from '@/components/settings/host-scope/use-host-setting'
import { useStructuredAgentSessionHostExecutionPhase } from '../session/status/structured-agent-session-status-hooks'
import type { McpTrayViewProps } from './NativeChatMcpTray'
import { useOrcaMcpProblems } from './use-orca-mcp-problems'

const useAgentSessionMcpPanel = createAgentSessionMcpPanelHook({
  useCallback,
  useEffect,
  useRef,
  useState
})

// Sign-in belongs in the user's browser, where their accounts are.
const openSignInPage = (url: string): void => {
  openAppHttpLink(url, { destination: 'system' })
}

export type NativeChatMcpServersArgs = {
  sessionId: string
  target: RuntimeClientTarget
  agent: string
  agentLabel: string
  /** A new value re-reads the servers. */
  opens: number
}

/**
 * A read of a chat's MCP servers for the session menu and the Session tab.
 * Mirrors NativeChatMcpTray's own read (kept untouched upstream); Orca's sign-in dialog stays in `/mcp`.
 */
export function useNativeChatMcpServers({
  sessionId,
  target,
  agent,
  agentLabel,
  opens
}: NativeChatMcpServersArgs): Omit<McpTrayViewProps, 'onClose'> {
  const call = useCallback(
    (operation: AgentSessionMcpOperation) =>
      callStructuredAgentSession<AgentSessionMcpResult>(target, 'agentSession.mcp', {
        sessionId,
        operation
      }),
    [sessionId, target]
  )
  // An agent at rest has no servers to list; re-read once it starts or stops.
  const phase = useStructuredAgentSessionHostExecutionPhase(sessionId, target)
  // Only a host whose MCP servers are on has a settings page for them.
  const managed = useStructuredAgentSessionHostCapability(target, MCP_SERVERS_RUNTIME_CAPABILITY)
  const panel = useAgentSessionMcpPanel(call, openSignInPage, `${opens}:${phase}`, {
    reconnectFeedback: managed
  })
  const readAgain = panel.retry
  const [retrying, setRetrying] = useState(false)
  const retry = useCallback(() => {
    setRetrying(true)
    void readAgain().finally(() => setRetrying(false))
  }, [readAgain])
  const { problems, checking } = useOrcaMcpProblems(
    target,
    agent,
    managed ? uncheckedOrcaMcpServerIds(panel.servers) : ''
  )
  const servers = useMemo(
    () => withOrcaMcpProblems(panel.servers, problems, agent),
    [agent, panel.servers, problems]
  )
  const hostName = useSettingsHostLabel(target)
  return {
    state: servers === panel.servers ? panel : { ...panel, servers },
    checking,
    hostName,
    agentLabel,
    runtime: target.kind === 'local' ? 'local' : 'remote',
    run: (operation) => void panel.run(operation),
    retry,
    retrying,
    dismissSignIn: panel.dismissSignIn,
    openUrl: openSignInPage,
    ...(managed ? { manageServers: () => openMcpServersSettings(target) } : {})
  }
}
