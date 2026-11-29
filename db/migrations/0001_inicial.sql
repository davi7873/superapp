-- 0001 Esquema inicial (PostgreSQL 16).
-- Motor de chat: Stream (ver docs/DECISIONS.md). Los mensajes viven en Stream;
-- aquí solo se guardan referencias: el canal (chat_channels.stream_cid) y el id del mensaje.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Usuarios y sesiones
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone         text UNIQUE NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{6,14}$'), -- formato E.164
  email         text UNIQUE,
  display_name  text,                                   -- se pide justo después del alta
  avatar_url    text,
  locale        text NOT NULL DEFAULT 'es',
  timezone      text NOT NULL DEFAULT 'Europe/Madrid',
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Códigos de acceso por SMS. Solo se guarda el HMAC del código, nunca el código.
CREATE TABLE phone_verifications (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone        text NOT NULL,
  code_hash    text NOT NULL,
  attempts     int  NOT NULL DEFAULT 0,
  expires_at   timestamptz NOT NULL,
  consumed_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX phone_verifications_phone_created ON phone_verifications (phone, created_at DESC);

-- Tokens de renovación de sesión. Solo se guarda su hash SHA-256.
CREATE TABLE refresh_tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text UNIQUE NOT NULL,
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refresh_tokens_user ON refresh_tokens (user_id);

-- Organizaciones (versión Empresa)
CREATE TABLE organizations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  created_by  uuid NOT NULL REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TYPE org_role AS ENUM ('admin', 'manager', 'employee');

CREATE TABLE memberships (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role            org_role NOT NULL DEFAULT 'employee',
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id)
);
CREATE INDEX memberships_user ON memberships (user_id);

-- Módulos activables, por usuario o por organización (uno de los dos)
CREATE TABLE enabled_modules (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid REFERENCES users(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE,
  module_key      text NOT NULL,
  enabled         boolean NOT NULL DEFAULT true,
  CHECK ((user_id IS NOT NULL) <> (organization_id IS NOT NULL))
);
-- Un UNIQUE normal no detecta duplicados cuando una columna es NULL; por eso dos índices parciales.
CREATE UNIQUE INDEX enabled_modules_user_key ON enabled_modules (user_id, module_key) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX enabled_modules_org_key  ON enabled_modules (organization_id, module_key) WHERE organization_id IS NOT NULL;

-- Referencia a los canales de Stream (para permisos por organización y enlaces desde eventos, encuestas y pagos)
CREATE TABLE chat_channels (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_cid      text UNIQUE NOT NULL,
  organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE,
  kind            text NOT NULL CHECK (kind IN ('direct', 'group', 'channel')),
  created_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- Encuestas dentro del chat. Stream tiene encuestas nativas: en la semana 3 se decide si usarlas
-- y, en ese caso, estas tablas se eliminan.
CREATE TABLE polls (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id         uuid NOT NULL REFERENCES chat_channels(id) ON DELETE CASCADE,
  stream_message_id  text UNIQUE NOT NULL,
  created_by         uuid NOT NULL REFERENCES users(id),
  question           text NOT NULL,
  multiple           boolean NOT NULL DEFAULT false,
  closes_at          timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE poll_options (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id  uuid NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  label    text NOT NULL,
  position int NOT NULL DEFAULT 0
);

CREATE TABLE poll_votes (
  poll_option_id uuid NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  voted_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_option_id, user_id)
);

-- Calendario y eventos (los creados en un chat guardan canal y mensaje de Stream)
CREATE TABLE events (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id           uuid NOT NULL REFERENCES users(id),
  organization_id    uuid REFERENCES organizations(id) ON DELETE CASCADE,
  channel_id         uuid REFERENCES chat_channels(id) ON DELETE SET NULL,
  stream_message_id  text,
  title              text NOT NULL,
  description        text,
  location           text,
  starts_at          timestamptz NOT NULL,
  ends_at            timestamptz NOT NULL,
  all_day            boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at >= starts_at)
);
CREATE INDEX events_owner_starts ON events (owner_id, starts_at);

CREATE TABLE event_attendees (
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status   text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  PRIMARY KEY (event_id, user_id)
);
CREATE INDEX event_attendees_user ON event_attendees (user_id);

-- Versión Empresa: clientes, citas, proyectos, tareas
CREATE TABLE clients (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            text NOT NULL,
  phone           text,
  email           text,
  notes           text,
  tags            text[] NOT NULL DEFAULT '{}',
  linked_user_id  uuid REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX clients_org ON clients (organization_id);

CREATE TABLE appointments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  client_id       uuid REFERENCES clients(id) ON DELETE SET NULL,
  assigned_to     uuid REFERENCES users(id),
  event_id        uuid REFERENCES events(id) ON DELETE SET NULL,
  starts_at       timestamptz NOT NULL,
  ends_at         timestamptz NOT NULL,
  status          text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'done', 'cancelled')),
  notes           text,
  CHECK (ends_at >= starts_at)
);
CREATE INDEX appointments_org_starts ON appointments (organization_id, starts_at);

CREATE TABLE projects (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  client_id       uuid REFERENCES clients(id) ON DELETE SET NULL,
  name            text NOT NULL,
  status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'done')),
  due_date        date,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tasks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  assigned_to uuid REFERENCES users(id),
  title       text NOT NULL,
  status      text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
  due_date    date,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Pagos (ÚLTIMA FASE): sin datos bancarios sensibles, solo referencias del proveedor
CREATE TABLE bank_links (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider      text NOT NULL,
  provider_ref  text NOT NULL,
  bank_name     text,
  iban_last4    text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id         uuid REFERENCES chat_channels(id) ON DELETE SET NULL,
  stream_message_id  text,
  payer_id           uuid NOT NULL REFERENCES users(id),
  receiver_id        uuid NOT NULL REFERENCES users(id),
  amount_cents       bigint NOT NULL CHECK (amount_cents > 0),
  currency           char(3) NOT NULL DEFAULT 'EUR',
  concept            text,
  provider_ref       text,
  status             text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'authorised', 'completed', 'failed')),
  created_at         timestamptz NOT NULL DEFAULT now()
);
