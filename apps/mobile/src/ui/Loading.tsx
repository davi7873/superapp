import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme/ThemeProvider';
import { AppText } from './AppText';

/** Pantalla de carga. Con `message` explica por qué espera (por ejemplo, sin conexión). */
export function Loading({ message }: { message?: string }) {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={[styles.container, { backgroundColor: colors.background, gap: spacing.md, padding: spacing.xl }]}>
      <ActivityIndicator color={colors.primary} accessibilityLabel={message ?? t('common.loading')} />
      {message ? (
        <AppText color="textMuted" style={styles.center} accessibilityLiveRegion="polite">
          {message}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
});
