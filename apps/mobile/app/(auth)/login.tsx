import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorKey } from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthContext';
import { AppText } from '../../src/ui/AppText';
import { Button } from '../../src/ui/Button';
import { Screen } from '../../src/ui/Screen';
import { TextField } from '../../src/ui/TextField';

export default function LoginScreen() {
  const { t } = useTranslation();
  const { requestCode } = useAuth();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await requestCode(phone);
      router.push({ pathname: '/verify', params: { phone: result.phone } });
    } catch (e) {
      setError(t(errorKey(e), { defaultValue: t('errors.generic') }));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <AppText variant="title">{t('auth.phone.title')}</AppText>
      <AppText color="textMuted">{t('auth.phone.subtitle')}</AppText>
      <TextField
        label={t('auth.phone.label')}
        placeholder={t('auth.phone.placeholder')}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        autoFocus
        returnKeyType="send"
        onSubmitEditing={submit}
        error={error}
      />
      <Button label={t('auth.phone.submit')} onPress={submit} loading={loading} disabled={phone.trim().length < 6} />
    </Screen>
  );
}
