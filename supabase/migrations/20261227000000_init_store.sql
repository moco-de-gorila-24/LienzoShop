-- LienzoShop: custom t-shirts (one base model) printed with catalog designs.
-- A customer picks a design, a shirt color and a size. Printed on demand: no stock tracking.
-- Prices are integer cents (MXN): price = design.price_cents + size.extra_cents.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user) + admin flag
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Catalog: designs, shirt colors, sizes
-- ---------------------------------------------------------------------------
create table public.designs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  image_url text not null,            -- transparent PNG/SVG printed on the shirt
  price_cents integer not null check (price_cents >= 0),  -- full shirt price with this design
  is_active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger designs_touch before update on public.designs
  for each row execute function public.touch_updated_at();

create table public.shirt_colors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  hex text not null check (hex ~ '^#[0-9a-fA-F]{6}$'),
  is_active boolean not null default true,
  position integer not null default 0
);

create table public.shirt_sizes (
  code text primary key,              -- 'CH', 'M', 'G', ...
  extra_cents integer not null default 0 check (extra_cents >= 0),
  is_active boolean not null default true,
  position integer not null default 0
);

-- ---------------------------------------------------------------------------
-- Orders (written only by Edge Functions using the service role)
-- ---------------------------------------------------------------------------
create type public.order_status as enum ('pending', 'paid', 'fulfilled', 'cancelled', 'refunded');

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  email text,
  status public.order_status not null default 'pending',
  currency text not null default 'mxn',
  subtotal_cents integer not null default 0,
  shipping_cents integer not null default 0,
  total_cents integer not null default 0,
  stripe_session_id text unique,
  stripe_payment_intent_id text,
  shipping_address jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_user_idx on public.orders (user_id);

create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

-- Each line is a snapshot of what to print, so later catalog edits don't change past orders.
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  design_id uuid references public.designs (id) on delete set null,
  design_name text not null,
  design_image_url text not null,
  color_name text not null,
  color_hex text not null,
  size text not null,
  unit_price_cents integer not null,
  quantity integer not null check (quantity > 0)
);

create index order_items_order_idx on public.order_items (order_id);

-- Marks an order paid. Idempotent: a repeated webhook for a non-pending order does nothing.
create or replace function public.mark_order_paid(
  p_order_id uuid,
  p_payment_intent text,
  p_email text,
  p_shipping_address jsonb,
  p_shipping_cents integer,
  p_total_cents integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_count integer;
begin
  update public.orders
     set status = 'paid',
         stripe_payment_intent_id = p_payment_intent,
         email = coalesce(p_email, email),
         shipping_address = p_shipping_address,
         shipping_cents = coalesce(p_shipping_cents, shipping_cents),
         total_cents = coalesce(p_total_cents, total_cents)
   where id = p_order_id and status = 'pending';

  get diagnostics updated_count = row_count;
  return updated_count > 0;
end;
$$;

revoke execute on function public.mark_order_paid from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.designs enable row level security;
alter table public.shirt_colors enable row level security;
alter table public.shirt_sizes enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "profiles: read own" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy "profiles: update own name" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());
-- users must not grant themselves admin
revoke update on public.profiles from anon, authenticated;
grant update (full_name) on public.profiles to authenticated;

create policy "designs: public read active" on public.designs
  for select using (is_active or public.is_admin());
create policy "designs: admin write" on public.designs
  for all using (public.is_admin()) with check (public.is_admin());

create policy "colors: public read active" on public.shirt_colors
  for select using (is_active or public.is_admin());
create policy "colors: admin write" on public.shirt_colors
  for all using (public.is_admin()) with check (public.is_admin());

create policy "sizes: public read active" on public.shirt_sizes
  for select using (is_active or public.is_admin());
create policy "sizes: admin write" on public.shirt_sizes
  for all using (public.is_admin()) with check (public.is_admin());

create policy "orders: read own" on public.orders
  for select using (user_id = auth.uid() or public.is_admin());
create policy "orders: admin update" on public.orders
  for update using (public.is_admin()) with check (public.is_admin());

create policy "order_items: read own" on public.order_items
  for select using (
    exists (select 1 from public.orders o
            where o.id = order_id and (o.user_id = auth.uid() or public.is_admin()))
  );

-- ---------------------------------------------------------------------------
-- Storage bucket for design artwork (public read, admin write)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('designs', 'designs', true)
on conflict (id) do nothing;

create policy "designs bucket: public read" on storage.objects
  for select using (bucket_id = 'designs');
create policy "designs bucket: admin insert" on storage.objects
  for insert with check (bucket_id = 'designs' and public.is_admin());
create policy "designs bucket: admin update" on storage.objects
  for update using (bucket_id = 'designs' and public.is_admin());
create policy "designs bucket: admin delete" on storage.objects
  for delete using (bucket_id = 'designs' and public.is_admin());
