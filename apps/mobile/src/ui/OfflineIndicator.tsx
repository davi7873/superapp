import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme/ThemeProvider';
import { AppText } from './AppText';

/** Aviso discreto de la cabecera cuando no hay conexión. La sesión se conserva y se reintenta sola. */
export function OfflineIndicator() {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={t('common.offlineRetrying')}
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginHorizontal: spacing.lg }}
    >
      <Ionicons name="cloud-offline-outline" size={16} color={colors.textMuted} />
      <AppText variant="caption" color="textMuted">
        {t('common.offline')}
      </AppText>
    </View>
  );
}
