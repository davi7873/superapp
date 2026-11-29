import { Text, TextProps } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { ColorTokens, TypographyVariant } from '../theme/tokens';

interface Props extends TextProps {
  variant?: TypographyVariant;
  color?: keyof ColorTokens;
}

export function AppText({ variant = 'body', color = 'text', style, ...rest }: Props) {
  const { typography, colors } = useTheme();
  return (
    <Text
      accessibilityRole={variant === 'title' || variant === 'heading' ? 'header' : undefined}
      style={[typography[variant], { color: colors[color] }, style]}
      {...rest}
    />
  );
}
