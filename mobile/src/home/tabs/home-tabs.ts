import { Easing } from 'react-native-reanimated'

export type HomeTabId = 'feed' | 'chat' | 'bots' | 'agents' | 'usage' | 'automations'

// Chat talks to the Mac's local model directly; every other tab works through a paired computer.
export const HOME_TABS: readonly HomeTabId[] = [
  'feed',
  'chat',
  'bots',
  'agents',
  'usage',
  'automations'
]

/** Strong ease-out for things entering or reacting to a touch. */
export const HOME_EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1)
