# Super app de chat: versión Personal y Empresa

Contexto del proyecto para Claude Code. Léelo entero antes de tocar código.

## Qué estamos construyendo
Un chat estilo WhatsApp con funciones de agenda, tareas y proyectos (estilo WeChat), en dos versiones:
- **Personal:** chat 1:1 y grupos, calendario propio, encuestas y eventos dentro del chat (los eventos se añaden al calendario), recordatorios y listas compartidas.
- **Empresa:** todo lo de Personal, más clientes, citas, proyectos y tareas, y acceso de empleados con roles (administrador, gestor, empleado).
- Ambas versiones permiten activar o desactivar módulos. Las extensiones de terceros llegan después de la primera versión.
- **Plataformas:** móvil (iOS y Android), web y escritorio (sobre todo empresas).
- **Pagos:** última fase. Transferencia banco a banco desde el chat mediante un proveedor de banca abierta (PSD2) con licencia. La app no guarda dinero ni es un banco.

## Plazo
8 semanas de desarrollo, y 4 más para pagos. Si una semana se retrasa, se recorta alcance, no calidad. El plan completo está en `docs/PLAN.md`.

## Principio de diseño (requisito de entrega)
La app tiene que ser muy intuitiva y fácil de usar. Una función que no se entiende sin explicación no sale en la primera versión.
- Al abrir solo se ven chats y calendario. Clientes, proyectos y extensiones aparecen al activarse.
- Crear una encuesta, un evento o un pago es un botón junto al campo de mensaje, a uno o dos toques.
- Mismo diseño y atajos en móvil, web y escritorio.
- Alta en menos de un minuto (teléfono + código). Las empresas se configuran con un asistente corto.
- Valores por defecto razonables. Modo oscuro y accesibilidad (lectores de pantalla).
- Sistema de diseño (colores, tipografía, componentes) definido en la semana 1.

## Stack (decidido el 2026-11-29, ver `docs/DECISIONS.md`)
| Capa | Elección |
|---|---|
| Cliente móvil y web | React Native con Expo y Expo Router, i18next para textos |
| Escritorio | Tauri (o Electron) envolviendo la web. Se decide en la semana 6 |
| Backend | TypeScript (NestJS), API REST + WebSocket, `pg` con SQL parametrizado |
| Base de datos | PostgreSQL 16 + Redis. Migraciones SQL en `db/migrations/` |
| Chat | Stream (gestionado, región UE). En la base de datos solo se guardan referencias |
| Archivos | Scaleway Object Storage (compatible con S3) |
| Notificaciones | FCM y APNs |
| Despliegue | Docker, GitHub Actions, Scaleway París (RGPD) |
| Repositorio | Monorepo con npm workspaces (`backend`, `apps/mobile`) |

## Reglas de trabajo
- Trabaja por módulo, en una rama por funcionalidad, con tests. El dueño del proyecto revisa antes de fusionar.
- Nunca guardes claves, contraseñas ni datos reales en el repositorio. Usa `.env` (ignorado por git) y mantén `.env.example` al día.
- Autenticación, permisos entre organizaciones, cifrado y pagos requieren revisión humana antes de producción.
- Usa librerías probadas para cifrado. No escribas criptografía propia.
- Antes de una decisión de arquitectura grande, apúntala en `docs/DECISIONS.md` y pregunta.
- Mensajes de commit claros y en español.
- Textos de la interfaz en español, preparados para traducción (no escribir textos fijos en el código).

## Estructura de carpetas
```
apps/
  mobile/      app móvil (iOS y Android) y web
  desktop/     envoltorio de escritorio
backend/       API, WebSocket, trabajos en segundo plano
db/            esquema y migraciones
docs/          plan, decisiones, notas
```

## Estado actual
- [ ] Semana 1: código escrito; lint, tipos, tests unitarios, e2e y compilación pasan. Falta CD y revisión humana.
  - [x] Decisiones de stack (`docs/DECISIONS.md`)
  - [x] Migración inicial `db/migrations/0001_inicial.sql`, adaptada a Stream
  - [x] Login por teléfono en el backend (`backend/src/auth`), con tests unitarios y e2e
  - [x] Esqueleto de la app: login, código, nombre, pestañas Chats y Calendario
  - [x] Sistema de diseño (`docs/DISENO.md`, `apps/mobile/src/theme`)
  - [x] CI en GitHub Actions (`.github/workflows/ci.yml`)
  - [x] `npm install`, lint, tipos, tests unitarios (18 backend + 19 app), compilación del backend y exportación web
  - [x] Expo actualizado a la SDK 58 (React Native 0.88, React 19.3, TypeScript 6 en la app). Jest 30 en ambos paquetes
  - [x] PostgreSQL en Docker, migración `0001_inicial.sql` aplicada y test e2e del login en verde
  - [x] `package-lock.json` en el repositorio y CI con `npm ci`
  - [x] `git init` y primer commit en `main`
  - [x] Repositorio en GitHub (`davi7873/superapp`, privado) y primera CI en verde
  - [ ] Despliegue continuo (CD) en Scaleway (falta la cuenta)
  - [x] Borrar `db/schema.sql` (sustituido por la migración)
  - [x] Revisión independiente del login recibida (`docs/REVISION-LOGIN.md`). Corregidos R1 (configuración con fallo seguro), R2 (margen de 30 s al renovar la sesión, con clave propia `REFRESH_DERIVATION_KEY` y renovaciones simultáneas probadas) y R3 (sin internet no se pierde la sesión; la web no guarda el usuario), con tests
  - [ ] Revisión humana de las correcciones R1 a R3 antes de fusionar la rama `fix/revision-login`

## Pendientes de seguridad del login (de `docs/REVISION-LOGIN.md`)
Cada uno con la semana en que debe estar hecho. No se puede desplegar para usuarios reales (semana 4) con R4, R5, R6, R7, R8 o R10 abiertos.
- [ ] **Semana 4, antes del primer despliegue:** configurar el proxy de confianza (`trust proxy`) solo con la red del balanceador de Scaleway (R4)
- [ ] **Semana 4, antes del primer despliegue:** fijar el algoritmo JWT (`HS256`) al firmar y verificar, y exigir HTTPS con HSTS (R10)
- [ ] **Semana 4:** sesión de la web en cookie `httpOnly`, `Secure` y `SameSite`, con protección CSRF, en lugar de `localStorage` (R5)
- [ ] **Semana 4:** tope diario de intentos fallidos por teléfono, con bloqueo temporal (R6)
- [ ] **Antes de la semana 4:** protección contra el abuso de SMS: límites por IP y país, lista de países, CAPTCHA si hay señales de abuso y alertas de gasto (R7)
- [ ] **Antes de la semana 4:** detección de reutilización de tokens de renovación, revocando toda la familia del usuario. Tiene que respetar el margen de 30 s de R2: repetir dentro del margen con el sucesor sin usar no es un robo (R8)
- [ ] **Semana 4:** reintentar el cierre de sesión sin internet. Hoy, si no hay conexión al cerrar sesión, la app borra la sesión local pero el token de renovación sigue válido en el servidor hasta que caduca (60 días). Guardar el cierre pendiente y enviarlo al recuperar la conexión
- [ ] **Semana 7:** tarea periódica que borre códigos y tokens caducados, con el plazo documentado para el RGPD (R9)

Actualiza esta lista al terminar cada semana.
