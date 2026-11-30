import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { NativeChatMessage } from '../../../../../../shared/native-chat/native-chat-types'
import { NativeChatDockedTaskList } from './NativeChatDockedTaskList'

const hermesPlan: NativeChatMessage[] = [
  {
    id: 'plan',
    role: 'system',
    timestamp: 1,
    source: 'transcript',
    blocks: [
      {
        type: 'text',
        presentation: 'plan-document',
        text: [
          '- [x] Read the ReelVault queue',
          '- [~] Summarize the three new videos',
          '- [ ] Post the digest to Discord'
        ].join('\n')
      }
    ]
  }
]

const call = (callId: string, name: string, input: unknown, output: string) =>
  [
    { type: 'tool-call' as const, callId, name, input, state: 'completed' as const },
    { type: 'tool-result' as const, callId, output }
  ] as const

const claudeTasks: NativeChatMessage[] = [
  {
    id: 'tasks',
    role: 'assistant',
    timestamp: 1,
    source: 'transcript',
    blocks: [
      ...call(
        'c1',
        'TaskCreate',
        { subject: 'Map explorer data', description: '' },
        'Task #1 created'
      ),
      ...call(
        'c2',
        'TaskCreate',
        { subject: 'Add branch row', description: '' },
        'Task #2 created'
      ),
      ...call(
        'c3',
        'TaskCreate',
        { subject: 'Lint and typecheck', description: '' },
        'Task #3 created'
      ),
      ...call('u1', 'TaskUpdate', { taskId: '1', status: 'completed' }, 'Updated'),
      ...call(
        'u2',
        'TaskUpdate',
        { taskId: '2', status: 'in_progress', activeForm: 'Adding branch row' },
        'Updated'
      )
    ]
  }
]

export const hermes = defineFixture({
  width: 520,
  render: () => <NativeChatDockedTaskList messages={hermesPlan} />
})

export const claude = defineFixture({
  width: 520,
  render: () => <NativeChatDockedTaskList messages={claudeTasks} />
})
