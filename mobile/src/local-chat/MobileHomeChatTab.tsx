import { ScrollView, View } from 'react-native'
import { useRouter } from 'expo-router'
import { MessageCircle, Settings, SquarePen } from 'lucide-react-native'
import { MobileHomeTabHeader, MobileHomeTabHeaderButton } from '../home/tabs/MobileHomeTabHeader'
import { MobileHomeTabEmpty } from '../home/tabs/MobileHomeTabEmpty'
import { ListGroup, ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { loadLocalChatSettings } from './local-chat-settings'
import { createLocalChatConversation, useLocalChatConversations } from './local-chat-store'

/** Chat mode: talk to the model on the Mac, with no computer paired or awake. */
export function MobileHomeChatTab(props: { bottomInset: number }) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(stylesSheet)
  const router = useRouter()
  const conversations = useLocalChatConversations()
  const open = (id: string) => router.push(`/local-chat/${id}`)
  const newChat = () => {
    void loadLocalChatSettings().then((settings) =>
      open(createLocalChatConversation(settings.model))
    )
  }
  return (
    <View style={styles.fill}>
      <MobileHomeTabHeader
        title={t('home.tabs.chat', 'Chat')}
        trailing={
          <>
            <MobileHomeTabHeaderButton
              icon={Settings}
              accessibilityLabel={t('localChat.settingsTitle', 'Chat settings')}
              onPress={() => router.push('/local-chat-settings')}
            />
            <MobileHomeTabHeaderButton
              icon={SquarePen}
              accessibilityLabel={t('localChat.newChat', 'New chat')}
              onPress={newChat}
            />
          </>
        }
      />
      {conversations.length === 0 ? (
        <MobileHomeTabEmpty
          icon={MessageCircle}
          title={t('localChat.tabEmptyTitle', 'Chat with your Mac')}
          message={t(
            'localChat.tabEmptyBody',
            'Talks straight to the model on your Mac. Your computer can stay off. Tap the pen to start.'
          )}
          centred
        />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: props.bottomInset }]}
          showsVerticalScrollIndicator={false}
        >
          <ListGroup>
            {conversations.map((conversation) => (
              <ListRow
                key={conversation.id}
                title={conversation.title || t('localChat.newChat', 'New chat')}
                subtitle={lastLine(conversation.turns.at(-1)?.content)}
                subtitleLines={1}
                value={conversation.model}
                navigates
                onPress={() => open(conversation.id)}
              />
            ))}
          </ListGroup>
        </ScrollView>
      )}
    </View>
  )
}

function lastLine(text: string | undefined): string | undefined {
  const line = text?.replace(/\s+/g, ' ').trim()
  return line ? line.slice(0, 120) : undefined
}

const stylesSheet = themedStyleSheet(() => ({
  fill: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm }
}))
