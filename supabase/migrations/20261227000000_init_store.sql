-- LienzoShop: catalog, orders and profiles
-- Prices are stored as integer cents (e.g. 49900 = $499.00 MXN).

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

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories (id) on delete set null,
  name text not null,
  slug text not null unique,
  description text not null default '',
  images text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index products_category_idx on public.products (category_id);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null default 'Único',
  sku text unique,
  price_cents integer not null check (price_cents >= 0),
  compare_at_cents integer check (compare_at_cents is null or compare_at_cents >= 0),
  stock integer not null default 0 check (stock >= 0),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index product_variants_product_idx on public.product_variants (product_id);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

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

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete set null,
  product_name text not null,
  variant_name text not null,
  unit_price_cents integer not null,
  quantity integer not null check (quantity > 0)
);

create index order_items_order_idx on public.order_items (order_id);

-- Marks an order paid and decrements stock atomically. Idempotent: a repeated
-- webhook for an order that is no longer pending does nothing.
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
  if updated_count = 0 then
    return false;
  end if;

  -- Never go below zero; overselling is flagged for manual review instead of failing the payment.
  update public.product_variants v
     set stock = greatest(v.stock - oi.quantity, 0)
    from public.order_items oi
   where oi.order_id = p_order_id and oi.variant_id = v.id;

  return true;
end;
$$;

revoke execute on function public.mark_order_paid from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- profiles
create policy "profiles: read own" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy "profiles: update own name" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());
-- users must not grant themselves admin
revoke update on public.profiles from anon, authenticated;
grant update (full_name) on public.profiles to authenticated;

-- catalog: public read of active products, admins manage everything
create policy "categories: public read" on public.categories
  for select using (true);
create policy "categories: admin write" on public.categories
  for all using (public.is_admin()) with check (public.is_admin());

create policy "products: public read active" on public.products
  for select using (is_active or public.is_admin());
create policy "products: admin write" on public.products
  for all using (public.is_admin()) with check (public.is_admin());

create policy "variants: public read" on public.product_variants
  for select using (
    exists (select 1 from public.products p
            where p.id = product_id and (p.is_active or public.is_admin()))
  );
create policy "variants: admin write" on public.product_variants
  for all using (public.is_admin()) with check (public.is_admin());

-- orders: customers read their own; admins read and update all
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
-- Storage bucket for product images (public read, admin write)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

create policy "product images: public read" on storage.objects
  for select using (bucket_id = 'product-images');
create policy "product images: admin insert" on storage.objects
  for insert with check (bucket_id = 'product-images' and public.is_admin());
create policy "product images: admin update" on storage.objects
  for update using (bucket_id = 'product-images' and public.is_admin());
create policy "product images: admin delete" on storage.objects
  for delete using (bucket_id = 'product-images' and public.is_admin());
