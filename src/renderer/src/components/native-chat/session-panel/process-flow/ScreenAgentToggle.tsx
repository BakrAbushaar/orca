import { useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { openCommandInNewTerminal } from '@/lib/terminal/open-command-in-new-terminal'
import { useAppStore } from '@/store/index'
import {
  getRemoteConnectionIdForWorktree,
  isWindowsRendererRuntime
} from '@/store/terminals/tabs/creation/terminal-workspace-routing'
import { screenAgentCommand } from './screen-agent-command'

const APP_KEY = 'orca.screenAgent.app'

// The terminal the screen agent runs in. Module state so it outlives the Session tab being closed.
let agentTabId: string | null = null
const listeners = new Set<() => void>()
function setAgentTabId(id: string | null): void {
  agentTabId = id
  listeners.forEach((listener) => listener())
}
function useAgentTabId(): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => agentTabId
  )
}

/**
 * The Flows header's screen-agent switch: On asks for a task and the window to work in, then runs
 * LocalAI's screen_agent.py in a new terminal (which shows up as a flow); Off closes that terminal,
 * which stops it. Windows only, since the agent drives Windows windows.
 */
export function ScreenAgentToggle(): React.JSX.Element | null {
  const t = useTranslate()
  const tabId = useAgentTabId()
  const running = useAppStore(
    (state) =>
      tabId !== null &&
      Object.values(state.tabsByWorktree).some((tabs) => tabs.some((tab) => tab.id === tabId))
  )
  const [asking, setAsking] = useState(false)
  const [task, setTask] = useState('')
  const [app, setApp] = useState(() => localStorage.getItem(APP_KEY) ?? 'Chrome')
  if (!isWindowsRendererRuntime()) {
    return null
  }
  const start = (): void => {
    const store = useAppStore.getState()
    const worktreeId = store.activeWorktreeId
    if (worktreeId && getRemoteConnectionIdForWorktree(store, worktreeId)) {
      toast.error(
        t(
          'components.native-chat.sessionPanel.flow.screenAgentLocalOnly',
          'Switch to a workspace on this computer first; the screen agent runs here.'
        )
      )
      return
    }
    const id = openCommandInNewTerminal(screenAgentCommand(task, app), 'powershell')
    if (!id) {
      toast.error(
        t(
          'components.native-chat.runInTerminalUnavailable',
          'Open a workspace first to run this in a terminal.'
        )
      )
      return
    }
    localStorage.setItem(APP_KEY, app.trim())
    setAgentTabId(id)
    setTask('')
    setAsking(false)
  }
  const label = t('components.native-chat.sessionPanel.flow.screenAgent', 'Screen agent')
  return (
    <Popover open={asking} onOpenChange={setAsking}>
      <PopoverAnchor asChild>
        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
          {label}
          <Switch
            size="compact"
            checked={running || asking}
            aria-label={label}
            data-screen-agent-toggle=""
            onCheckedChange={(on) => {
              if (on) {
                setAsking(true)
              } else if (running && tabId) {
                useAppStore.getState().closeTab(tabId)
                setAgentTabId(null)
              } else {
                setAsking(false)
              }
            }}
          />
        </label>
      </PopoverAnchor>
      <PopoverContent align="end" className="w-72">
        <form
          className="flex flex-col gap-2 p-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (task.trim() && app.trim()) {
              start()
            }
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="screen-agent-task" variant="settings">
              {t('components.native-chat.sessionPanel.flow.screenAgentTask', 'What should it do?')}
            </Label>
            <Textarea
              id="screen-agent-task"
              autoFocus
              rows={3}
              value={task}
              onChange={(event) => setTask(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
              placeholder={t(
                'components.native-chat.sessionPanel.flow.screenAgentTaskHint',
                'Read question 2 and type my draft answer in the box'
              )}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="screen-agent-app" variant="settings">
              {t('components.native-chat.sessionPanel.flow.screenAgentApp', 'In which window')}
            </Label>
            <Input
              id="screen-agent-app"
              value={app}
              onChange={(event) => setApp(event.target.value)}
              placeholder={t(
                'components.native-chat.sessionPanel.flow.screenAgentAppHint',
                'Chrome'
              )}
            />
          </div>
          <p className="text-2xs text-muted-foreground">
            {t(
              'components.native-chat.sessionPanel.flow.screenAgentNote',
              'It takes over the mouse and keyboard. Submitting needs your OK on Discord. Turn the switch off to stop it.'
            )}
          </p>
          <Button type="submit" size="xs" className="w-full" disabled={!task.trim() || !app.trim()}>
            {t('components.native-chat.sessionPanel.flow.screenAgentStart', 'Start')}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}
