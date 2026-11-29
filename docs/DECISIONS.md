# Decisiones

## Pendientes
- [ ] **Proveedor de SMS** para el login (Twilio Verify, Vonage Verify, MessageBird/Bird u otro). Necesario antes de la semana 4 (versión de pruebas). Criterios: precio por SMS en España, entrega en la UE, detección de fraude por bombeo de SMS. Mientras tanto, `SMS_PROVIDER=console` escribe el código en la consola del backend (solo desarrollo).
- [ ] **Escritorio:** Tauri o Electron. Recomendación: Tauri (instalador mucho más pequeño). Se decide en la semana 6.
- [ ] **Nombre definitivo del producto.** Provisional: `superapp` (`com.superapp.app`). Cambiar antes de la semana 4, cuando se suba la versión de pruebas a las tiendas.
- [ ] **Encuestas:** usar las encuestas nativas de Stream o las tablas propias (`polls`). Se decide en la semana 3.
- [ ] **Sesión en web:** de momento el token de renovación se guarda en `localStorage`. Pasar a una cookie `httpOnly` en la semana 4 (`docs/REVISION-LOGIN.md`, R5).

## Tomadas

### 2026-11-29: Motor de chat: Stream (servicio gestionado)
- **Motivo:** es lo más rápido para cumplir el plazo de 8 semanas. Trae SDK y componentes de interfaz para React Native, tiene región en la UE y no obliga a operar un servidor de chat.
- **Consecuencias:** los mensajes viven en Stream. En la base de datos solo se guarda `chat_channels.stream_cid` y el id del mensaje de Stream en eventos, encuestas y pagos. Las tablas `conversations`, `conversation_members` y `messages` del borrador se eliminan. Se paga por usuario activo al mes (revisar el coste en la semana 4). Hay dependencia del proveedor: si hiciera falta migrar, Matrix es la alternativa.

### 2026-11-29: Cliente: React Native con Expo (móvil y web)
- **Motivo:** el mismo lenguaje (TypeScript) que el backend. La web se genera como HTML real, lo que funciona mejor con lectores de pantalla. Expo simplifica la compilación y el envío a las tiendas (EAS).
- **Navegación:** Expo Router (rutas por archivos, iguales en móvil y web).
- **Textos:** i18next, con los textos en `apps/mobile/src/i18n/locales/`.

### 2026-11-29: Backend: NestJS (TypeScript), API REST, PostgreSQL con SQL directo
- **Motivo:** se confirma el stack propuesto. Se usa `pg` con consultas parametrizadas, sin ORM, para tener control total del SQL y de los permisos.
- **Migraciones:** archivos `.sql` numerados en `db/migrations/`, aplicados en orden por `backend/src/database/migrate.ts` (con transacción por archivo y bloqueo para que no migren dos procesos a la vez).

### 2026-11-29: Nube: Scaleway (París)
- **Motivo:** empresa europea con PostgreSQL gestionado, almacenamiento compatible con S3 y contenedores. Más barata que AWS y encaja bien con el RGPD.
- **Pendiente:** crear la cuenta y configurar el despliegue continuo (CD) desde `main`. La integración continua (CI) ya construye la imagen Docker.

### 2026-11-29: Repositorio: monorepo con npm workspaces
- **Motivo:** viene incluido con Node; no hace falta otra herramienta. Paquetes: `backend` y `apps/mobile`.

### 2026-11-29: Login por teléfono
- Código de 6 cifras, válido 5 minutos, 5 intentos por código, un reenvío cada 30 s y 5 códigos por hora por teléfono. Además hay un límite por IP.
- Solo se guarda el HMAC-SHA256 del código (con una clave `OTP_PEPPER` que no está en la base de datos) y el hash SHA-256 de los tokens de renovación.
- Sesión: token de acceso JWT de 15 minutos y token de renovación de 60 días, que cambia en cada uso. Repetir la misma renovación durante 30 s devuelve la misma respuesta, por si se perdió (2026-11-29, `docs/REVISION-LOGIN.md`, R2).
- Configuración: los valores de desarrollo solo se aceptan con `NODE_ENV=development` o `test` explícito; cualquier otro valor se trata como producción (R1).
- Los errores devuelven un `code` estable (p. ej. `auth.code_invalid`) que traduce el cliente.
- **Requiere revisión humana antes de producción** (regla de `CLAUDE.md`). Revisión independiente del 2026-11-29 y pendientes de seguridad en `docs/REVISION-LOGIN.md`.
