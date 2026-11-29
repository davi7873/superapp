import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../src/ui/EmptyState';

// Semana 2: lista de conversaciones con Stream.
export default function ChatsScreen() {
  const { t } = useTranslation();
  return <EmptyState title={t('chats.emptyTitle')} body={t('chats.emptyBody')} />;
}
