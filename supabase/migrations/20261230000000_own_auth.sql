-- Accounts and sessions are ours now (server/auth.ts), no longer Supabase Auth's.
-- They live in a schema that Supabase's public API doesn't expose: only our API's own connection reads it.
create schema private;
revoke all on schema private from public;

create table private.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  password_hash text,  -- bcrypt
  created_at timestamptz not null default now()
);

-- Only the SHA-256 of each token is stored: reading these tables isn't enough to enter an account.
create table private.sessions (
  token_hash text primary key,
  user_id uuid not null references private.users (id) on delete cascade,
  expires_at timestamptz not null
);
create index sessions_user_idx on private.sessions (user_id);

create table private.password_resets (
  token_hash text primary key,
  user_id uuid not null references private.users (id) on delete cascade,
  expires_at timestamptz not null
);
create index password_resets_user_idx on private.password_resets (user_id);

-- To limit how often someone can try. Rows older than a day are deleted by the API.
create table private.auth_attempts (
  key text not null,
  created_at timestamptz not null default now()
);
create index auth_attempts_key_idx on private.auth_attempts (key, created_at);
create index auth_attempts_created_idx on private.auth_attempts (created_at);

alter table private.users enable row level security;
alter table private.sessions enable row level security;
alter table private.password_resets enable row level security;
alter table private.auth_attempts enable row level security;

-- Everyone keeps their id and their password: Supabase Auth also uses bcrypt.
insert into private.users (id, email, password_hash, created_at)
select id, lower(email), nullif(encrypted_password, ''), coalesce(created_at, now()) from auth.users;

alter table public.profiles
  drop constraint profiles_id_fkey,
  add constraint profiles_id_fkey foreign key (id) references private.users (id) on delete cascade;
alter table public.orders
  drop constraint orders_user_id_fkey,
  add constraint orders_user_id_fkey foreign key (user_id) references private.users (id) on delete set null;
alter table public.addresses
  drop constraint addresses_user_id_fkey,
  add constraint addresses_user_id_fkey foreign key (user_id) references private.users (id) on delete cascade;

-- The API creates the profile. Cascade also drops the trigger on auth.users, a table that isn't ours to alter.
drop function public.handle_new_user() cascade;
