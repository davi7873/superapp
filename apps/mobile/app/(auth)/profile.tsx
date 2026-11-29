import { Redirect } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorKey } from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthContext';
import { AppText } from '../../src/ui/AppText';
import { Button } from '../../src/ui/Button';
import { Screen } from '../../src/ui/Screen';
import { TextField } from '../../src/ui/TextField';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { status, updateDisplayName } = useAuth();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (status === 'signedOut') return <Redirect href="/login" />;

  const submit = async () => {
    if (!name.trim()) return;
    setLoading(true);
    setError(null);
    try {
      await updateDisplayName(name.trim()); // al tener nombre, el layout lleva a los chats
    } catch (e) {
      setError(t(errorKey(e), { defaultValue: t('errors.generic') }));
      setLoading(false);
    }
  };

  return (
    <Screen>
      <AppText variant="title">{t('auth.profile.title')}</AppText>
      <AppText color="textMuted">{t('auth.profile.subtitle')}</AppText>
      <TextField
        label={t('auth.profile.label')}
        value={name}
        onChangeText={setName}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        maxLength={60}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={submit}
        error={error}
      />
      <Button label={t('auth.profile.submit')} onPress={submit} loading={loading} disabled={!name.trim()} />
    </Screen>
  );
}
