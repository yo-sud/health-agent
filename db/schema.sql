-- Neon/Postgres schema for Health Agent MVP (demo)
create extension if not exists pgcrypto;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text not null,
  password_hash text not null,
  role text not null default 'usuario' check (role in ('usuario','admin')),
  auth0_sub text unique,
  created_at timestamptz not null default now()
);

create table if not exists checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  checkin_date timestamptz not null default now(),
  main_symptom text not null,
  intensity int not null check (intensity between 0 and 10),
  duration_text text,
  associated_symptoms text,
  sleep_quality int check (sleep_quality between 0 and 10),
  mood int check (mood between 0 and 10),
  medication text,
  notes text,
  red_flags text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_checkins_user_date on checkins(user_id, checkin_date desc);

create table if not exists consult_summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  period_days int not null default 7,
  summary_text text not null,
  created_at timestamptz not null default now()
);

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  filename text not null,
  doc_type text,
  document_date date,
  extracted_text text,
  storage_path text,
  status text not null default 'uploaded',
  created_at timestamptz not null default now()
);

create table if not exists reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  kind text not null check (kind in ('cita','medicacion','checkin')),
  scheduled_at timestamptz not null,
  timezone text not null default 'America/Bogota',
  channel text not null default 'calendar' check (channel in ('calendar','email')),
  external_id text,
  safe_label text not null default 'Recordatorio de salud',
  created_at timestamptz not null default now()
);

-- CRM conversacional del mini-LLM (solo datos sintéticos de demostración).
-- También se crean automáticamente al arrancar la API si no existen.
create table if not exists chat_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  title varchar(120) not null default 'Nueva conversación',
  status varchar(30) not null default 'nuevo' check (status in ('nuevo','en_seguimiento','pendiente','resuelto')),
  tag varchar(40),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_chat_conversations_user_updated
  on chat_conversations(user_id, updated_at desc);

create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references chat_conversations(id) on delete cascade,
  role varchar(20) not null check (role in ('user','assistant')),
  content text not null,
  blocked boolean not null default false,
  source varchar(40) not null default 'mini-llm',
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_conversation_created
  on chat_messages(conversation_id, created_at);

-- Usuarios demo: se crean automáticamente al iniciar la API (seed) con password: Demo1234!
-- También puedes crearlos manualmente desde /login (registro).
