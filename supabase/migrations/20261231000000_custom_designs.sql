-- Customers upload their own artwork. An admin approves it, and only then can it be bought.

-- What a product costs with the customer's artwork. Null: the same as price_cents. With both null it can't be customized.
alter table public.products add column custom_price_cents integer check (custom_price_cents >= 0);
update public.products set custom_price_cents = 34900 where slug = 'camiseta';

-- 'uploading' until the API has checked the file.
create type public.custom_design_status as enum ('uploading', 'pending', 'approved', 'rejected');

create table public.custom_designs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references private.users (id) on delete cascade,
  email text not null,                -- to tell them the answer
  name text not null check (char_length(name) between 1 and 80),
  path text not null unique,          -- in the private bucket "custom-designs"
  width integer,                      -- pixels; null for an SVG, which prints well at any size
  height integer,
  status public.custom_design_status not null default 'uploading',
  reason text check (char_length(reason) <= 500),  -- why it was rejected, for the customer
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index custom_designs_user_idx on public.custom_designs (user_id, created_at);
create index custom_designs_status_idx on public.custom_designs (status, created_at);

-- No "on delete": what is in an order can't be deleted, because it has to be printed.
alter table public.order_items add column custom_design_id uuid references public.custom_designs (id);
create index order_items_custom_design_idx on public.order_items (custom_design_id);

alter table public.custom_designs enable row level security;
revoke all on public.custom_designs from anon, authenticated;
grant select, insert, delete on public.custom_designs to authenticated;
grant update (status, width, height, reason, reviewed_at) on public.custom_designs to authenticated;
grant select on public.custom_designs to service_role;

create policy "custom_designs: read own" on public.custom_designs
  for select using (user_id = auth.uid() or public.is_admin());
create policy "custom_designs: add own" on public.custom_designs
  for insert with check (user_id = auth.uid() and status = 'uploading');
-- The customer can only send it to be reviewed: approving is for admins.
create policy "custom_designs: send own" on public.custom_designs
  for update using (user_id = auth.uid() and status = 'uploading') with check (user_id = auth.uid() and status = 'pending');
create policy "custom_designs: admin review" on public.custom_designs
  for update using (public.is_admin()) with check (public.is_admin());
create policy "custom_designs: delete own" on public.custom_designs
  for delete using (user_id = auth.uid());

-- Private, and without policies: only our API reaches it, and it gives out links that expire.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('custom-designs', 'custom-designs', false, 20 * 1024 * 1024, array['image/png', 'image/svg+xml'])
on conflict (id) do nothing;
