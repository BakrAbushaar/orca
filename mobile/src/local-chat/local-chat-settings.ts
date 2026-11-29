import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'
import * as z from 'zod'

const SETTINGS_KEY = 'orca:localChat:settings'

export type LocalChatSettings = { readonly baseUrl: string; readonly model: string }

// The Mac Studio's LM Studio proxy, where `current` is whatever model is loaded.
export const DEFAULT_LOCAL_CHAT_SETTINGS: LocalChatSettings = {
  baseUrl: 'http://192.168.1.240:1235/v1',
  model: 'current'
}

const settingsSchema = z.object({ baseUrl: z.string().min(1), model: z.string().min(1) })

let cached: LocalChatSettings | null = null
const listeners = new Set<(settings: LocalChatSettings) => void>()

export async function loadLocalChatSettings(): Promise<LocalChatSettings> {
  if (cached) {
    return cached
  }
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY)
    const parsed = settingsSchema.safeParse(raw === null ? null : JSON.parse(raw))
    cached = parsed.success ? parsed.data : DEFAULT_LOCAL_CHAT_SETTINGS
  } catch {
    cached = DEFAULT_LOCAL_CHAT_SETTINGS
  }
  return cached
}

export async function saveLocalChatSettings(patch: Partial<LocalChatSettings>): Promise<void> {
  const next = { ...(await loadLocalChatSettings()), ...patch }
  cached = next
  listeners.forEach((listener) => listener(next))
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next)).catch(() => {})
}

/** Null until the first read. */
export function useLocalChatSettings(): LocalChatSettings | null {
  const [settings, setSettings] = useState<LocalChatSettings | null>(cached)
  useEffect(() => {
    listeners.add(setSettings)
    void loadLocalChatSettings().then(setSettings)
    return () => {
      listeners.delete(setSettings)
    }
  }, [])
  return settings
}
