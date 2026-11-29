import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../src/auth/AuthContext';
import { Loading } from '../../src/ui/Loading';

export default function AuthLayout() {
  const { status, user } = useAuth();
  if (status === 'loading') return <Loading />;
  if (status === 'signedIn' && user?.displayName) return <Redirect href="/chats" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
