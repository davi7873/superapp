// Todos los textos de la interfaz están en locales/*.json. Nunca escribas textos fijos en los componentes.
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import es from './locales/es.json';

export const resources = { es: { translation: es } } as const;

void i18n.use(initReactI18next).init({
  resources,
  lng: getLocales()[0]?.languageCode ?? 'es',
  fallbackLng: 'es',
  interpolation: { escapeValue: false },
});

export default i18n;
