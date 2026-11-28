import { useEffect, useState } from 'react'
import { ActivityIndicator } from 'react-native'
import { TextField } from '../components/composer-input/TextField'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsNote, SettingsScreen, SettingsSection } from '../settings/settings-screen-frame'
import {
  DEFAULT_LOCAL_CHAT_SETTINGS,
  saveLocalChatSettings,
  useLocalChatSettings
} from './local-chat-settings'
import { listLocalChatModels, type LocalChatModel } from './local-chat-stream'

type ModelsState =
  | { kind: 'loading' }
  | { kind: 'ready'; models: readonly LocalChatModel[] }
  | { kind: 'failed'; reason: string }

/** Where Chat mode sends messages: an OpenAI-compatible server such as the Mac's LM Studio proxy. */
export function MobileLocalChatSettingsScreen(props: { onBack: () => void }) {
  const t = useMobileTranslation()
  const settings = useLocalChatSettings()
  const [url, setUrl] = useState<string | null>(null)
  const [models, setModels] = useState<ModelsState>({ kind: 'loading' })
  const baseUrl = settings?.baseUrl
  useEffect(() => {
    if (!baseUrl) {
      return undefined
    }
    let live = true
    setModels({ kind: 'loading' })
    listLocalChatModels(baseUrl)
      .then((list) => live && setModels({ kind: 'ready', models: list }))
      .catch(
        (error: unknown) =>
          live &&
          setModels({
            kind: 'failed',
            reason: error instanceof Error ? error.message : String(error)
          })
      )
    return () => {
      live = false
    }
  }, [baseUrl])
  const commitUrl = () => {
    const next = url?.trim()
    if (next && next !== baseUrl) {
      void saveLocalChatSettings({ baseUrl: next })
    }
  }
  return (
    <SettingsScreen title={t('localChat.settingsTitle', 'Chat settings')} onBack={props.onBack}>
      <SettingsSection
        first
        title={t('localChat.serverSection', 'Server')}
        footer={t(
          'localChat.serverFooter',
          'An OpenAI-compatible address, such as LM Studio on your Mac. The phone must be able to reach it (home Wi-Fi or Tailscale).'
        )}
      >
        <TextField
          value={url ?? baseUrl ?? ''}
          onChangeText={setUrl}
          onEndEditing={commitUrl}
          onSubmitEditing={commitUrl}
          placeholder={DEFAULT_LOCAL_CHAT_SETTINGS.baseUrl}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="done"
          monospace
        />
      </SettingsSection>
      <SettingsSection
        title={t('localChat.modelSection', 'Model')}
        radioGroup
        footer={
          models.kind === 'failed' ? (
            <SettingsNote error>
              {t('localChat.modelsFailed', "Couldn't reach the server: {{reason}}", {
                reason: models.reason
              })}
            </SettingsNote>
          ) : (
            t('localChat.modelFooter', 'New chats use this model.')
          )
        }
      >
        {models.kind === 'ready' && models.models.length > 0 ? (
          models.models.map((model) => (
            <ListRow
              key={model.id}
              title={model.id}
              {...(model.loaded ? { subtitle: model.loaded } : {})}
              selected={settings?.model === model.id}
              accessibilityRole="radio"
              onPress={() => void saveLocalChatSettings({ model: model.id })}
            />
          ))
        ) : (
          <ListRow
            key="current"
            title={settings?.model ?? DEFAULT_LOCAL_CHAT_SETTINGS.model}
            selected
            accessory={models.kind === 'loading' ? <ActivityIndicator size="small" /> : undefined}
          />
        )}
      </SettingsSection>
    </SettingsScreen>
  )
}
