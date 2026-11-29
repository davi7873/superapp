# Imagen del backend. Se construye desde la raíz del repositorio:
#   docker build -f backend/Dockerfile -t superapp-backend .
FROM node:22-alpine AS build
WORKDIR /app/backend
COPY backend/package.json ./
RUN npm install
COPY backend ./
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app/backend
COPY --from=build /app/backend/package.json ./
COPY --from=build /app/backend/node_modules node_modules
COPY --from=build /app/backend/dist dist
# Las migraciones se leen desde /app/db/migrations
COPY db /app/db
USER node
EXPOSE 3000
# Antes de arrancar una versión nueva: node dist/database/migrate.js
CMD ["node", "dist/main.js"]
