-- Esquema inicial (PostgreSQL). Borrador de la semana 1: revisar y convertir en migraciones.
-- Las tablas de chat solo se usan si se elige motor de chat propio (ver docs/DECISIONS.md).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Usuarios y organizaciones
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone         text UNIQUE NOT NULL,
  email         text UNIQUE,
  display_name  text NOT NULL,
  avatar_url    text,
  locale        text NOT NULL DEFAULT 'es',
  created_at    timestamptz NOT NULL DEFAULT now()
);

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

-- Módulos activables, por usuario o por organización
CREATE TABLE enabled_modules (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid REFERENCES users(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE,
  module_key      text NOT NULL,
  enabled         boolean NOT NULL DEFAULT true,
  CHECK ((user_id IS NOT NULL) <> (organization_id IS NOT NULL)),
  UNIQUE (user_id, organization_id, module_key)
);

-- Chat (solo si el motor es propio)
CREATE TABLE conversations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE,
  kind            text NOT NULL CHECK (kind IN ('direct', 'group', 'channel')),
  title           text,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE conversation_members (
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);

CREATE TABLE messages (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       uuid NOT NULL REFERENCES users(id),
  kind            text NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'file', 'voice', 'poll', 'event', 'payment')),
  body            text,
  payload         jsonb,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_conversation_created ON messages (conversation_id, created_at DESC);

-- Encuestas dentro del chat
CREATE TABLE polls (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id  uuid UNIQUE NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  question    text NOT NULL,
  multiple    boolean NOT NULL DEFAULT false,
  closes_at   timestamptz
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

-- Calendario y eventos (los eventos creados en el chat se enlazan con message_id)
CREATE TABLE events (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        uuid NOT NULL REFERENCES users(id),
  organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE,
  message_id      uuid REFERENCES messages(id) ON DELETE SET NULL,
  title           text NOT NULL,
  description     text,
  location        text,
  starts_at       timestamptz NOT NULL,
  ends_at         timestamptz NOT NULL,
  all_day         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at >= starts_at)
);
CREATE INDEX events_owner_starts ON events (owner_id, starts_at);

CREATE TABLE event_attendees (
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status   text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  PRIMARY KEY (event_id, user_id)
);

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

CREATE TABLE appointments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  client_id       uuid REFERENCES clients(id) ON DELETE SET NULL,
  assigned_to     uuid REFERENCES users(id),
  event_id        uuid REFERENCES events(id) ON DELETE SET NULL,
  starts_at       timestamptz NOT NULL,
  ends_at         timestamptz NOT NULL,
  status          text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'done', 'cancelled')),
  notes           text
);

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

-- Pagos (ÚLTIMA FASE): sin guardar datos bancarios sensibles, solo referencias del proveedor
CREATE TABLE bank_links (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider          text NOT NULL,
  provider_ref      text NOT NULL,
  bank_name         text,
  iban_last4        text,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id    uuid REFERENCES messages(id) ON DELETE SET NULL,
  payer_id      uuid NOT NULL REFERENCES users(id),
  receiver_id   uuid NOT NULL REFERENCES users(id),
  amount_cents  bigint NOT NULL CHECK (amount_cents > 0),
  currency      char(3) NOT NULL DEFAULT 'EUR',
  concept       text,
  provider_ref  text,
  status        text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'authorised', 'completed', 'failed')),
  created_at    timestamptz NOT NULL DEFAULT now()
);
