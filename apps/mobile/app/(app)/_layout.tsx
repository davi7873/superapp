import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../src/auth/AuthContext';
import { useTheme } from '../../src/theme/ThemeProvider';
import { Loading } from '../../src/ui/Loading';
import { OfflineIndicator } from '../../src/ui/OfflineIndicator';

// Al abrir solo se ven Chats y Calendario. Clientes, proyectos, etc. se añadirán como pestañas
// cuando el módulo esté activado (semana 6).
export default function AppLayout() {
  const { t } = useTranslation();
  const { status, user, offline } = useAuth();
  const { colors } = useTheme();

  if (status === 'loading') return <Loading message={offline ? t('common.offlineRetrying') : undefined} />;
  if (status === 'signedOut') return <Redirect href="/login" />;
  if (!user?.displayName) return <Redirect href="/profile" />;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.divider },
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerRight: () => (offline ? <OfflineIndicator /> : null),
      }}
    >
      <Tabs.Screen
        name="chats"
        options={{
          title: t('tabs.chats'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="chatbubbles-outline" color={focused ? colors.primary : colors.textMuted} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: t('tabs.calendar'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="calendar-outline" color={focused ? colors.primary : colors.textMuted} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
