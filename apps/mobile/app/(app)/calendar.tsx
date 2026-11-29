import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../src/ui/EmptyState';

// Semana 3: calendario personal y eventos creados desde el chat.
export default function CalendarScreen() {
  const { t } = useTranslation();
  return <EmptyState title={t('calendar.emptyTitle')} body={t('calendar.emptyBody')} />;
}
