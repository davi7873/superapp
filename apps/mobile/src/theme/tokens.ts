// Sistema de diseño: única fuente de colores, espacios y tipografía. Ver docs/DISENO.md.
// No escribas colores ni tamaños sueltos en las pantallas: usa estos tokens con useTheme().

export type ColorScheme = 'light' | 'dark';

export interface ColorTokens {
  background: string; // fondo de pantalla
  surface: string; // tarjetas, campos, burbujas propias
  text: string; // texto principal
  textMuted: string; // texto secundario
  primary: string; // acción principal, enlaces, pestaña activa
  onPrimary: string; // texto sobre primary
  border: string; // borde de campos (contraste mínimo 3:1)
  divider: string; // separadores decorativos
  danger: string; // errores
  success: string; // confirmaciones
}

export const colors: Record<ColorScheme, ColorTokens> = {
  light: {
    background: '#FFFFFF',
    surface: '#F3F4F6',
    text: '#111827',
    textMuted: '#4B5563',
    primary: '#1D4ED8',
    onPrimary: '#FFFFFF',
    border: '#6B7280',
    divider: '#E5E7EB',
    danger: '#B91C1C',
    success: '#047857',
  },
  dark: {
    background: '#0B0F17',
    surface: '#161B26',
    text: '#E5E7EB',
    textMuted: '#9CA3AF',
    primary: '#8AB4F8',
    onPrimary: '#0B1220',
    border: '#9CA3AF',
    divider: '#273043',
    danger: '#F87171',
    success: '#34D399',
  },
};

/** Escala de 4 en 4. */
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 6, md: 10, lg: 16, pill: 999 } as const;

/** Fuente del sistema (San Francisco, Roboto, Segoe UI): se lee bien y respeta el tamaño de letra del usuario. */
export const typography = {
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
} as const;

export type TypographyVariant = keyof typeof typography;

/** Tamaño mínimo de cualquier elemento pulsable (pautas de Android e iOS). */
export const minTouchTarget = 48;

/** Ancho máximo del contenido en web y escritorio, para que no se estire en pantallas grandes. */
export const maxContentWidth = 480;
