-- The customer's account: phone, delivery addresses, and their Stripe customer.
-- Cards are never stored here: Stripe keeps them, tied to stripe_customer_id.

alter table public.profiles
  add column phone text check (phone ~ '^[0-9]{10}$'),
  add column stripe_customer_id text unique;  -- written only by Edge Functions
alter table public.profiles
  add constraint profiles_full_name_length check (char_length(full_name) <= 120) not valid;
grant update (phone) on public.profiles to authenticated;

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipient text not null check (char_length(recipient) between 1 and 120),
  phone text not null check (phone ~ '^[0-9]{10}$'),
  street text not null check (char_length(street) between 1 and 200),        -- calle y número
  neighborhood text not null check (char_length(neighborhood) between 1 and 120),  -- colonia
  details text not null default '' check (char_length(details) <= 200),      -- interior, referencias
  postal_code text not null check (postal_code ~ '^[0-9]{5}$'),
  city text not null check (char_length(city) between 1 and 120),
  state text not null check (char_length(state) between 1 and 10),           -- Stripe's code: 'Son.', 'CDMX'
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create index addresses_user_idx on public.addresses (user_id);
create unique index addresses_one_default on public.addresses (user_id) where is_default;

-- The first address is the default one, and choosing another replaces it.
create or replace function public.keep_one_default_address()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and not exists (select 1 from public.addresses where user_id = new.user_id) then
    new.is_default = true;
  end if;
  if new.is_default then
    update public.addresses set is_default = false
     where user_id = new.user_id and id <> new.id and is_default;
  end if;
  return new;
end;
$$;

create trigger addresses_default before insert or update of is_default on public.addresses
  for each row execute function public.keep_one_default_address();

-- Deleting the default address passes the role to the most recent one left.
create or replace function public.replace_deleted_default_address()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.addresses set is_default = true
   where id = (select id from public.addresses where user_id = old.user_id order by created_at desc limit 1);
  return null;
end;
$$;

create trigger addresses_default_deleted after delete on public.addresses
  for each row when (old.is_default) execute function public.replace_deleted_default_address();

alter table public.addresses enable row level security;
grant select, insert, update, delete on public.addresses to authenticated;
create policy "addresses: own" on public.addresses
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
