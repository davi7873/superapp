import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorKey } from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthContext';
import { AppText } from '../../src/ui/AppText';
import { Button } from '../../src/ui/Button';
import { Screen } from '../../src/ui/Screen';
import { TextField } from '../../src/ui/TextField';

const RESEND_SECONDS = 30;

export default function VerifyScreen() {
  const { t } = useTranslation();
  const { phone = '' } = useLocalSearchParams<{ phone: string }>();
  const { verifyCode, requestCode } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const submit = async (value = code) => {
    if (value.length !== 6 || loading) return;
    setLoading(true);
    setError(null);
    try {
      const user = await verifyCode(phone, value);
      // Usuario nuevo: pedir el nombre. Si ya lo tiene, el layout lo lleva a los chats.
      if (!user.displayName) router.replace('/profile');
    } catch (e) {
      setError(t(errorKey(e), { defaultValue: t('errors.generic') }));
      setCode('');
    } finally {
      setLoading(false);
    }
  };

  const onChange = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    if (digits.length === 6) void submit(digits); // se envía solo al completar el código
  };

  const resend = async () => {
    setError(null);
    try {
      const result = await requestCode(phone);
      setResendIn(result.resendInSeconds);
    } catch (e) {
      setError(t(errorKey(e), { defaultValue: t('errors.generic') }));
    }
  };

  return (
    <Screen>
      <AppText variant="title">{t('auth.code.title')}</AppText>
      <AppText color="textMuted">{t('auth.code.subtitle', { phone })}</AppText>
      <TextField
        label={t('auth.code.label')}
        value={code}
        onChangeText={onChange}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={6}
        autoFocus
        error={error}
      />
      <Button label={t('auth.code.submit')} onPress={() => submit()} loading={loading} disabled={code.length !== 6} />
      {resendIn > 0 ? (
        <AppText color="textMuted" accessibilityLiveRegion="polite">
          {t('auth.code.resendIn', { seconds: resendIn })}
        </AppText>
      ) : (
        <Button variant="text" label={t('auth.code.resend')} onPress={resend} />
      )}
      <Button variant="text" label={t('auth.code.changePhone')} onPress={() => router.back()} />
    </Screen>
  );
}
