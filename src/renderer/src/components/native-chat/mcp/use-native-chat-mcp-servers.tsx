import { useCallback, useEffect, useRef, useState } from 'react'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type {
  AgentSessionMcpOperation,
  AgentSessionMcpResult
} from '../../../../../shared/agent-session/options/protocol/agent-session-mcp'
import { createAgentSessionMcpPanelHook } from '../../../../../shared/agent-session/view/use-agent-session-mcp-panel'
import { MCP_SERVERS_RUNTIME_CAPABILITY } from '../../../../../shared/mcp-servers/mcp-servers'
import { useStructuredAgentSessionHostCapability } from '@/runtime/native-chat/host-capabilities/structured-agent-session-host-capability'
import { openMcpServersSettings } from '@/components/settings/navigation/open-mcp-servers-settings'
import { useStructuredAgentSessionHostExecutionPhase } from '../session/status/structured-agent-session-status-hooks'
import type { McpTrayViewProps } from './NativeChatMcpTray'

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
  agentLabel: string
  /** A new value re-reads the servers. */
  opens: number
}

/** One read of a chat's MCP servers and the actions on them, for `/mcp`'s tray and the session menu. */
export function useNativeChatMcpServers({
  sessionId,
  target,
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
  const panel = useAgentSessionMcpPanel(call, openSignInPage, `${opens}:${phase}`)
  const readAgain = panel.retry
  const [retrying, setRetrying] = useState(false)
  // Only a host whose MCP servers are on has a settings page for them.
  const managed = useStructuredAgentSessionHostCapability(target, MCP_SERVERS_RUNTIME_CAPABILITY)
  const retry = useCallback(() => {
    setRetrying(true)
    void readAgain().finally(() => setRetrying(false))
  }, [readAgain])
  return {
    state: panel,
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
