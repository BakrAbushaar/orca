import { splitCommandLine } from '../../../../../../shared/process-map/process-map-parsers'
import type {
  ProcessFlowColumnId,
  ProcessFlowInput,
  ProcessFlowStep,
  ProcessFlowTerminal
} from './process-flow-types'

export type TerminalFlowParts = {
  label: string
  steps: ProcessFlowStep[]
  host: { column: ProcessFlowColumnId; label: string } | null
}

/** The machine a terminal's `ssh` reaches: a configured one by any of its names, else the name typed. */
function sshHost(
  target: string,
  input: ProcessFlowInput
): { column: ProcessFlowColumnId; label: string } {
  const wanted = target.toLowerCase()
  const machine = input.machines?.find((each) =>
    each.sshNames.some((name) => name.toLowerCase() === wanted)
  )
  // The model server already has its own column; an SSH session to it lands there too.
  if (machine?.modelServer) {
    return { column: 'models', label: machine.label }
  }
  return machine
    ? { column: `host:machine:${machine.id}`, label: machine.label }
    : { column: `host:ssh:${target}`, label: target }
}

/** A terminal as a flow: the terminal here, then its program, or its SSH hop and the remote side. */
export function terminalFlowParts(
  terminal: ProcessFlowTerminal,
  input: ProcessFlowInput
): TerminalFlowParts {
  const { t } = input
  const name =
    terminal.workspace ??
    (terminal.title || t('components.native-chat.sessionPanel.flow.terminal', 'Terminal'))
  const steps: ProcessFlowStep[] = [
    {
      id: 'terminal',
      column: 'here',
      title: name,
      detail: t('components.native-chat.sessionPanel.flow.terminal', 'Terminal'),
      state: 'done',
      tone: 'live',
      facts: [
        [t('components.native-chat.sessionPanel.flow.folder', 'Folder'), terminal.cwd],
        ...(terminal.title
          ? [
              [
                t('components.native-chat.sessionPanel.flow.title', 'Title'),
                terminal.title
              ] as const
            ]
          : [])
      ]
    }
  ]
  if (terminal.sshTarget) {
    const host = sshHost(terminal.sshTarget, input)
    const who = `${terminal.sshUser ? `${terminal.sshUser}@` : ''}${terminal.sshTarget}`
    const remote = terminal.sshRemoteCommand
    steps.push({
      id: 'ssh',
      column: host.column,
      title: host.label,
      detail: who,
      state: remote ? 'done' : 'now',
      tone: 'live',
      hop: 'SSH',
      facts: [
        [t('components.native-chat.sessionPanel.flow.connection', 'Connection'), `ssh ${who}`],
        [t('components.native-chat.sessionPanel.flow.command', 'Command'), terminal.command]
      ]
    })
    if (remote) {
      const [program = remote, ...rest] = splitCommandLine(remote)
      steps.push({
        id: 'remote',
        column: host.column,
        title: program,
        detail:
          rest.join(' ') || t('components.native-chat.sessionPanel.flow.remote', 'remote command'),
        state: 'now',
        tone: 'live',
        facts: [[t('components.native-chat.sessionPanel.flow.command', 'Command'), remote]]
      })
    }
    return { label: `ssh ${terminal.sshTarget}`, steps, host }
  }
  const args = splitCommandLine(terminal.command).slice(1).join(' ')
  steps.push({
    id: 'program',
    column: 'here',
    title: terminal.program,
    detail: args || t('components.native-chat.sessionPanel.flow.running', 'Running'),
    state: 'now',
    tone: 'live',
    facts: [[t('components.native-chat.sessionPanel.flow.command', 'Command'), terminal.command]]
  })
  return {
    label: terminal.workspace ? `${terminal.program} · ${terminal.workspace}` : terminal.program,
    steps,
    host: null
  }
}
