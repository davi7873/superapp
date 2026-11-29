# Super app de chat: Personal y Empresa

Chat con calendario, encuestas y eventos, y una versión Empresa con clientes, citas, proyectos y tareas.

- Contexto y reglas para Claude Code: `CLAUDE.md`
- Plan de 8 semanas más pagos: `docs/PLAN.md`
- Decisiones tomadas y pendientes: `docs/DECISIONS.md`
- Sistema de diseño: `docs/DISENO.md`
- Base de datos: `db/migrations/`

## Requisitos
- [Node.js 22 LTS](https://nodejs.org)
- [Git](https://git-scm.com)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (para PostgreSQL y Redis en local)
- Para probar en el teléfono: la app Expo Go, o un emulador de Android o iOS

## Puesta en marcha
```powershell
npm install                 # instala backend y app
npm run db:up               # arranca PostgreSQL y Redis en Docker
npm run migrate             # crea las tablas
npm run dev:backend         # API en http://localhost:3000
npm run dev:app             # en otra terminal; pulsa w para web, o escanea el QR con Expo Go
```
No hace falta crear `.env` para desarrollar: todo tiene valores por defecto. Copia `.env.example` a `.env` solo si quieres cambiar algo.

**Login en desarrollo:** el código SMS no se envía; aparece en la terminal del backend como `[solo desarrollo] Código para +34...`.

**Teléfono real o emulador de Android:** `localhost` no apunta a tu ordenador. Pon en `.env` `EXPO_PUBLIC_API_URL=http://<IP-de-tu-ordenador>:3000` (o `http://10.0.2.2:3000` en el emulador de Android).

## Tests
```powershell
npm test                          # tests unitarios de backend y app
npm run test:e2e -w backend       # flujo de login contra PostgreSQL (requiere npm run db:up)
npm run lint
npm run typecheck
```
