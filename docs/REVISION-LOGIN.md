# Revisión del login (2026-11-29)

Hallazgos de una revisión independiente del login por teléfono (backend `backend/src/auth`, app `apps/mobile/src/auth`).
Aquí se recogen tal como los resumió el dueño del proyecto. Las prioridades, y las semanas que la revisión no fijaba, son una propuesta: ajústalas si el informe original dice otra cosa.

**Prioridad.** Alta: riesgo de seguridad o de pérdida de datos si llega a usuarios reales. Media: debilidad que conviene cerrar, sin riesgo inmediato.

## Resumen

| Id | Hallazgo | Prioridad | Estado | Plazo |
|---|---|---|---|---|
| R1 | La configuración no falla de forma segura | Alta | ✅ Corregido | — |
| R2 | La sesión se pierde si no llega la respuesta de la renovación | Media | ✅ Corregido | — |
| R3 | Arrancar sin internet manda al login | Media | ✅ Corregido | — |
| R4 | Falta configurar el proxy de confianza | Alta | Pendiente | Antes de desplegar (semana 4) |
| R5 | En la web la sesión se guarda en `localStorage` | Alta | Pendiente | Semana 4 |
| R6 | No hay tope diario de intentos fallidos por teléfono | Media | Pendiente | Semana 4 |
| R7 | No hay protección contra el abuso de SMS | Alta | Pendiente | Antes de la semana 4 |
| R8 | No se detecta la reutilización de tokens de renovación | Alta | Pendiente | Antes de la semana 4 |
| R9 | No se borran los datos caducados (RGPD) | Media | Pendiente | Semana 7 |
| R10 | El algoritmo JWT no está fijado y no se exige HTTPS | Media | Pendiente | Antes de desplegar (semana 4) |

## Corregidos

### R1. La configuración no fallaba de forma segura (Alta)
**Problema.** Si `NODE_ENV` no era `production` (por ejemplo, sin definir o mal escrito), el backend arrancaba con secretos y base de datos de desarrollo.
**Corrección.** `loadConfig` solo acepta valores de desarrollo si `NODE_ENV` es exactamente `development` o `test`. En cualquier otro caso, también sin definir, se trata como producción:
- exige todas las variables, incluida `CORS_ORIGINS`;
- rechaza los secretos cortos o de ejemplo, y exige que `JWT_SECRET`, `OTP_PEPPER` y `REFRESH_DERIVATION_KEY` sean distintos;
- no permite el SMS de consola;
- rechaza los números no válidos en lugar de arrancar con `NaN`.

El script de migraciones aplica la misma regla a `DATABASE_URL`. `.env.example` incluye ahora `NODE_ENV=development` y la CI usa `NODE_ENV=test`.
**Tests.** `backend/src/config/config.spec.ts`: 17 casos. Cubren `NODE_ENV` sin definir, vacío, `production`, `staging`, `Development` y `dev`. Comprobado también con el backend compilado: con `NODE_ENV` vacío se niega a arrancar.

### R2. Margen de 30 segundos al renovar la sesión (Media)
**Problema.** Cada token de renovación servía una sola vez. Si la respuesta se perdía (mala cobertura, app cerrada), la app se quedaba con un token ya usado y se cerraba la sesión.
**Corrección.** Durante 30 s después de rotar un token, repetir la misma renovación devuelve exactamente la misma respuesta. Ningún token se guarda en claro:
- El token nuevo se deriva del anterior con un HMAC y una clave propia, `REFRESH_DERIVATION_KEY`, que no reutiliza `JWT_SECRET`. Sin esa clave no se puede calcular.
- El token de acceso se firma con la hora de la rotación, así que repetir la petición da el mismo token.
- La repetición solo se acepta si el sucesor sigue activo. Si ya se usó o se cerró sesión con él, se rechaza.
- Cerrar sesión con el token anterior revoca también el sucesor.
- Dos renovaciones simultáneas se ordenan con un bloqueo en la base de datos y reciben la misma respuesta. La rotación usa dos consultas: la primera bloquea y lee el token; la segunda lee el sucesor. Con una sola consulta (JOIN y `FOR UPDATE`), PostgreSQL relee el token tras el bloqueo pero conserva la foto anterior del sucesor, y la segunda petición recibía un 401. El test e2e lo reproducía antes de separarla.

**Consecuencia de seguridad: durante el margen, el token anterior devuelve una sesión válida.** Quien presente un token ya rotado en los 30 s siguientes, mientras su sucesor no se haya usado, recibe la misma sesión que la petición original: un token de acceso válido y el token de renovación sucesor. Es intencionado (si no, una respuesta perdida cerraría la sesión), pero amplía 30 s la ventana en que un token robado sirve. La detección de reutilización (R8) tiene que respetar este margen y no tratarlo como un robo.

Migración `0002_rotacion_tokens.sql` (columna `replaced_by`).
**Tests.** Unitarios en `auth.service.spec.ts` y `tokens.spec.ts`. Los e2e en `test/auth.e2e-spec.ts` cubren contra PostgreSQL:
- repetición dentro del margen;
- rechazo pasados 30 s;
- rechazo cuando el sucesor ya se usó;
- cierre de sesión con el token anterior;
- dos peticiones simultáneas: el test bloquea la fila del token, lanza las dos renovaciones y espera a que las dos estén bloqueadas en PostgreSQL antes de soltarlo, así que la carrera ocurre siempre.

### R3. Arrancar sin internet no debe mostrar el login (Media)
**Problema.** Al abrir la app sin conexión, la renovación fallaba y la app mostraba el login como si la sesión hubiera caducado.
**Corrección.** Solo un rechazo del servidor (401 o 400) cierra la sesión. Sin red, o con el servidor caído (5xx), la app:
- conserva la sesión;
- entra con el último usuario conocido, guardado en el almacenamiento seguro del móvil;
- muestra "Sin conexión" en la cabecera;
- reintenta con espera creciente (2 s, 4 s… hasta 60 s) y también al volver a primer plano.

Si no hay usuario guardado, espera en la pantalla de carga explicando que reintenta, nunca en el login.

**En la web el usuario no se guarda.** `localStorage` está al alcance de cualquier script inyectado, así que en la web el último usuario conocido no se guarda (y se borra el que hubiera dejado una versión anterior). Sin conexión, la web espera en la pantalla de carga.
**Tests.**
- `apps/mobile/src/auth/session.test.ts`: lógica de decisión, 14 casos.
- `apps/mobile/src/auth/AuthContext.test.tsx`: el proveedor real con la red simulada, 5 casos.
- `apps/mobile/src/auth/tokenStorage.test.ts`: la web no guarda ni lee el usuario de `localStorage`; el móvil usa el almacenamiento seguro, 4 casos.

Con el comportamiento antiguo, 6 de estos tests fallan.

## Pendientes

### R4. Proxy de confianza (Alta, antes de desplegar)
Detrás del balanceador de Scaleway, todas las peticiones llegarán con la IP del proxy. El límite por IP acabaría bloqueando a todos los usuarios a la vez, o a ninguno. Hay que configurar `trust proxy` en Express solo con la IP o la red del balanceador, nunca con `true`, que permitiría falsificar la IP con la cabecera `X-Forwarded-For`.

### R5. Cookie `httpOnly` en la web (Alta, semana 4)
En la web, el token de renovación está en `localStorage`, al alcance de cualquier script inyectado (XSS). Hay que emitirlo como cookie `httpOnly`, `Secure` y `SameSite=Strict`, limitada a `/auth`, y añadir protección CSRF en las rutas que la usan. En el móvil sigue en el llavero del sistema.

### R6. Tope diario de intentos fallidos por teléfono (Media, semana 4)
Hoy cada código admite 5 intentos y cada hora se pueden pedir 5 códigos. Eso permite unos 600 intentos al día contra un número. Hace falta un tope diario de fallos por teléfono, con bloqueo temporal al superarlo.

### R7. Abuso de SMS (Alta, antes de la semana 4)
Cada código cuesta dinero. Sin protección se puede usar la app para enviar SMS masivos a números de tarificación especial (fraude por bombeo de SMS). Medidas:
- límites por IP y por prefijo de país;
- lista de países permitidos;
- CAPTCHA o verificación del dispositivo cuando haya señales de abuso;
- alertas de gasto.

Elegir proveedor con detección de fraude incluida (ver `docs/DECISIONS.md`).

### R8. Detección de reutilización de tokens (Alta, antes de la semana 4)
Si se presenta un token ya rotado fuera del margen de 30 s, o cuyo sucesor ya se usó, es señal de que alguien lo ha robado. En ese caso hay que revocar toda la familia de tokens del usuario y obligarle a entrar de nuevo. La columna `replaced_by` (R2) ya permite seguir la cadena.

**Tiene que respetar el margen de R2.** Repetir un token ya rotado dentro de los 30 s, con su sucesor aún sin usar, es el caso normal de una respuesta perdida, no un robo: no debe revocar nada. Solo cuenta como reutilización:
- un token rotado presentado pasados los 30 s;
- un token rotado cuyo sucesor ya se usó o se revocó.

Hay que añadir tests que comprueben las dos cosas: la repetición dentro del margen no revoca la familia, y las dos situaciones anteriores sí.

### R9. Limpieza de datos caducados (Media, semana 7)
Los códigos SMS y los tokens caducados o revocados se acumulan con el número de teléfono asociado. Hace falta una tarea periódica que los borre pasado un plazo corto, y documentar ese plazo en el registro de tratamientos (RGPD, minimización de datos).

### R10. Algoritmo JWT fijado y HTTPS obligatorio (Media, antes de desplegar)
- **JWT:** fijar `algorithms: ['HS256']` al verificar y el algoritmo al firmar, para no depender de los valores por defecto de la librería.
- **HTTPS:** rechazar o redirigir las peticiones HTTP en producción y enviar la cabecera HSTS.
