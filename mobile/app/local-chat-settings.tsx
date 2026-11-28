import { useRouter } from 'expo-router'
import { MobileLocalChatSettingsScreen } from '../src/local-chat/MobileLocalChatSettingsScreen'

export default function LocalChatSettingsRoute() {
  const router = useRouter()
  return <MobileLocalChatSettingsScreen onBack={() => router.back()} />
}
