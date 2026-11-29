import { Redirect, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../src/auth/AuthContext';
import { Loading } from '../../src/ui/Loading';

export default function AuthLayout() {
  const { t } = useTranslation();
  const { status, user, offline } = useAuth();
  // Sin conexión al arrancar se queda aquí, explicando que reintenta; nunca manda al login.
  if (status === 'loading') return <Loading message={offline ? t('common.offlineRetrying') : undefined} />;
  if (status === 'signedIn' && user?.displayName) return <Redirect href="/chats" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
