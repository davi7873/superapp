import { Redirect } from 'expo-router';

// La pantalla inicial son los chats; el grupo (app) manda al login si no hay sesión.
export default function Index() {
  return <Redirect href="/chats" />;
}
