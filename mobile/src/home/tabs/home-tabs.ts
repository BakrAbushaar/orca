import { Easing } from 'react-native-reanimated'
import { EASE_OUT } from '../../components/motion/sheet-motion-values'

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

/** M0's strong ease-out, as Reanimated's easing. */
export const HOME_EASE_OUT = Easing.bezier(...EASE_OUT)
