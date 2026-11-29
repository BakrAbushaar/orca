import { useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { ArrowUp, Square, Trash2 } from 'lucide-react-native'
import { SettingsNavBar } from '../settings/settings-screen-frame'
import { NavBarButton } from '../components/nav-bar/NavBarButton'
import { MobileMarkdown } from '../components/markdown/MobileMarkdown'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { radii, spacing, typography } from '../theme/mobile-theme'
import {
  deleteLocalChatConversation,
  useLocalChatConversation,
  type LocalChatTurn
} from './local-chat-store'
import { useLocalChatSend } from './use-local-chat-send'

/** One chat with the model on the Mac; nothing here goes through a paired computer. */
export function MobileLocalChatScreen(props: { conversationId: string; onBack: () => void }) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const insets = useSafeAreaInsets()
  const conversation = useLocalChatConversation(props.conversationId)
  const { send, retry, stop, busy } = useLocalChatSend(props.conversationId)
  const [draft, setDraft] = useState('')
  const turns = conversation ? conversation.turns.toReversed() : []
  const submit = () => {
    send(draft)
    setDraft('')
  }
  const confirmDelete = () =>
    Alert.alert(t('localChat.deleteTitle', 'Delete this chat?'), undefined, [
      { text: t('localChat.cancel', 'Cancel'), style: 'cancel' },
      {
        text: t('localChat.delete', 'Delete'),
        style: 'destructive',
        onPress: () => {
          stop()
          deleteLocalChatConversation(props.conversationId)
          props.onBack()
        }
      }
    ])
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <SettingsNavBar
        title={conversation?.title || t('localChat.newChat', 'New chat')}
        onBack={props.onBack}
        trailing={
          conversation && conversation.turns.length > 0 ? (
            <NavBarButton
              icon={Trash2}
              accessibilityLabel={t('localChat.delete', 'Delete')}
              onPress={confirmDelete}
            />
          ) : null
        }
      />
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {turns.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              {t('localChat.emptyTitle', 'Ask your Mac anything')}
            </Text>
            <Text style={styles.emptyBody}>
              {t('localChat.emptyBody', 'Model: {{model}}. Your computer can stay off.', {
                model: conversation?.model ?? ''
              })}
            </Text>
          </View>
        ) : (
          <FlatList
            inverted
            data={turns}
            keyExtractor={(turn) => turn.id}
            contentContainerStyle={styles.list}
            keyboardDismissMode="interactive"
            renderItem={({ item }) => <Turn turn={item} onRetry={() => retry(item.id)} />}
          />
        )}
        <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder={t('localChat.placeholder', 'Message')}
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.accentBlue}
            multiline
          />
          <Pressable
            style={({ pressed }) => [
              styles.sendButton,
              !busy && !draft.trim() && styles.disabled,
              pressed && styles.pressed
            ]}
            accessibilityRole="button"
            accessibilityLabel={busy ? t('localChat.stop', 'Stop') : t('localChat.send', 'Send')}
            disabled={!busy && !draft.trim()}
            onPress={busy ? stop : submit}
          >
            {busy ? (
              <Square size={14} color={colors.onAccent} fill={colors.onAccent} />
            ) : (
              <ArrowUp size={18} color={colors.onAccent} strokeWidth={2.5} />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

function Turn({ turn, onRetry }: { turn: LocalChatTurn; onRetry: () => void }) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  if (turn.role === 'user') {
    return (
      <View style={styles.userBubble}>
        <Text style={styles.userText} selectable>
          {turn.content}
        </Text>
      </View>
    )
  }
  return (
    <View style={styles.assistant}>
      {turn.content ? (
        <MobileMarkdown content={turn.content} growing={turn.pending} streaming={turn.pending} />
      ) : turn.pending ? (
        <View style={styles.thinking}>
          <ActivityIndicator size="small" color={colors.textMuted} />
          <Text style={styles.meta}>
            {turn.reasoning
              ? t('localChat.thinking', 'Thinking…')
              : t('localChat.waiting', 'Waiting for the Mac…')}
          </Text>
        </View>
      ) : null}
      {turn.error || turn.empty ? (
        <View style={styles.errorRow}>
          <Text style={styles.errorText}>
            {turn.error
              ? t('localChat.failed', "Couldn't reach the model: {{reason}}", {
                  reason: turn.error
                })
              : t('localChat.emptyReply', 'The model sent an empty reply.')}
          </Text>
          <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8}>
            <Text style={styles.retry}>{t('localChat.retry', 'Retry')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  container: { flex: 1, backgroundColor: colors.chatCanvas },
  fill: { flex: 1 },
  list: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.md },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: typography.titleSize,
    fontWeight: '600',
    marginBottom: spacing.sm
  },
  emptyBody: { color: colors.textSecondary, fontSize: typography.bodySize, textAlign: 'center' },
  userBubble: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    backgroundColor: colors.chatUserSurface,
    borderColor: colors.chatUserBorder,
    borderWidth: 1,
    borderRadius: radii.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  userText: { color: colors.chatForegroundStrong, fontSize: 16 },
  assistant: { alignSelf: 'stretch', gap: spacing.sm },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  meta: { color: colors.textMuted, fontSize: typography.bodySize },
  errorRow: { gap: spacing.xs },
  errorText: { color: colors.statusRed, fontSize: typography.bodySize },
  retry: { color: colors.accentBlue, fontSize: typography.bodySize, fontWeight: '600' },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.chatCanvas
  },
  input: {
    flex: 1,
    maxHeight: 140,
    minHeight: 40,
    color: colors.textPrimary,
    fontSize: 16,
    backgroundColor: colors.composerSurface,
    borderColor: colors.composerBorder,
    borderWidth: 1,
    borderRadius: radii.floating,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 10
  },
  sendButton: {
    width: 36,
    height: 36,
    marginBottom: 2,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentBlue
  },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 }
}))
