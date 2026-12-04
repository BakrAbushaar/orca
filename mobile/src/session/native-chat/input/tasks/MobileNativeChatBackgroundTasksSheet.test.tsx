import { createElement, type ReactNode } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MobileBackgroundTasksSheetButton } from './MobileNativeChatBackgroundTasksSheet'
import { BACKGROUND_TASKS_SHEET_GROUPS } from './background-tasks-sheet.test-fixture'

vi.mock('react-native', () => ({
  StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
  Platform: { OS: 'ios', select: (o: Record<string, unknown>) => o.ios },
  useColorScheme: () => 'dark',
  Appearance: { getColorScheme: () => 'dark', addChangeListener: () => ({ remove: () => {} }) },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => {} }) },
  View: 'View',
  Text: 'Text',
  Pressable: 'Pressable'
}))
vi.mock('../../../../components/bottom-drawer/BottomDrawer', () => ({
  BottomDrawer: ({ visible, children }: { visible: boolean; children: ReactNode }) =>
    createElement('BottomDrawer', { visible }, visible ? children : null)
}))
vi.mock('../../../../components/nav-bar/SheetHeader', () => ({
  SheetHeader: (props: Record<string, unknown>) => createElement('SheetHeader', props)
}))
vi.mock('../../../../components/list/ListGroup', () => ({
  SectionHeader: (props: Record<string, unknown>) => createElement('SectionHeader', props)
}))
vi.mock('../../../../agents/presentation/AgentStateDot', () => ({
  AgentStateDot: () => createElement('AgentStateDot')
}))
vi.mock('./background-task-kind-icon', () => ({
  BackgroundTaskKindIcon: ({ kind }: { kind: string }) => createElement('KindIcon', { kind })
}))
vi.mock('../../../../i18n/use-mobile-translation', () => ({
  useMobileTranslation:
    () =>
    (_key: string, fallback: string, values?: Record<string, unknown>): string =>
      fallback.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(values?.[name] ?? ''))
}))

let renderer: ReactTestRenderer | null = null
afterEach(() => {
  act(() => renderer?.unmount())
  renderer = null
})

function texts(root: ReactTestRenderer): string {
  return root.root
    .findAll((node) => (node.type as unknown) === 'Text')
    .map((node) => node.children.filter((child) => typeof child === 'string').join(''))
    .join('|')
}

describe('Background tasks sheet', () => {
  it('opens from the strip with running cards and finished rows', () => {
    act(() => {
      renderer = create(
        createElement(MobileBackgroundTasksSheetButton, {
          groups: BACKGROUND_TASKS_SHEET_GROUPS,
          hostClockOffsetMs: 0
        })
      )
    })
    const root = renderer!
    expect(root.root.findByProps({ testID: 'background-tasks-sheet-open' })).toBeTruthy()
    expect(root.root.findAllByProps({ testID: 'background-tasks-sheet-running' })).toHaveLength(0)
    act(() => root.root.findByProps({ testID: 'background-tasks-sheet-open' }).props.onPress())

    expect(root.root.findAllByProps({ testID: 'background-tasks-sheet-running' })).toHaveLength(1)
    expect(root.root.findAllByProps({ testID: 'background-tasks-sheet-finished' })).toHaveLength(2)
    const finished = root.root.findAll(
      (node) => (node.type as unknown) === 'SectionHeader' && node.props.title === 'Finished'
    )
    expect(finished[0].props.count).toBe(2)
    const shown = texts(root)
    expect(shown).toContain('4 agents')
    expect(shown).toContain('502.7k tokens')
    expect(shown).toContain('research:benchmarks')
    expect(shown).toContain('Print the smallest READMEs')
    expect(shown).toContain('Shell')
  })
})
