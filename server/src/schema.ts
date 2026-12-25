import { pool } from "./db";

/**
 * Схема самодостаточна: приложение больше не зависит от Supabase и его таблиц.
 * Все запросы идут через API, поэтому RLS не нужен — доступ проверяется в API.
 */
const SCHEMA_SQL = `
create table if not exists users (
  id uuid primary key,
  email text not null,
  password_hash text not null,
  display_name text not null default 'Участник'
    check (char_length(btrim(display_name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists users_email_lower_idx on users (lower(email));

create table if not exists sessions (
  token_hash text primary key,
  user_id uuid not null references users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sessions_user_idx on sessions (user_id);
create index if not exists sessions_expires_idx on sessions (expires_at);

create table if not exists families (
  id uuid primary key,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  owner_id uuid not null references users (id) on delete cascade,
  invite_code text not null unique check (char_length(invite_code) between 6 and 12),
  created_at timestamptz not null default now()
);

create table if not exists members (
  family_id uuid not null references families (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id),
  unique (user_id)
);

create table if not exists plans (
  id uuid primary key,
  family_id uuid not null references families (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  location text not null default '' check (char_length(location) <= 120),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  needs_ride boolean not null default false,
  needs_car boolean not null default false,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plans_time_valid
    check (ends_at > starts_at and ends_at <= starts_at + interval '24 hours'),
  constraint plans_transport_valid
    check (not (needs_ride and needs_car))
);

create index if not exists plans_family_start_idx on plans (family_id, starts_at);
create index if not exists plans_family_user_start_idx on plans (family_id, user_id, starts_at);

create table if not exists plan_messages (
  id uuid primary key,
  plan_id uuid not null references plans (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists plan_messages_plan_created_idx on plan_messages (plan_id, created_at);
create index if not exists plan_messages_user_idx on plan_messages (user_id);

create table if not exists general_messages (
  id uuid primary key,
  family_id uuid not null references families (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists general_messages_family_created_idx on general_messages (family_id, created_at);
create index if not exists general_messages_user_idx on general_messages (user_id);
`;

export async function ensureSchema(): Promise<void> {
  await pool.query(SCHEMA_SQL);
}
