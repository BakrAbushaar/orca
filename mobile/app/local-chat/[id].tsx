import { useLocalSearchParams, useRouter } from 'expo-router'
import { MobileLocalChatScreen } from '../../src/local-chat/MobileLocalChatScreen'

export default function LocalChatRoute() {
  const router = useRouter()
  const params = useLocalSearchParams<{ id?: string | string[] }>()
  const id = Array.isArray(params.id) ? params.id[0] : params.id
  return <MobileLocalChatScreen conversationId={id ?? ''} onBack={() => router.back()} />
}
