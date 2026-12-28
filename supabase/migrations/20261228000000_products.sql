-- More than shirts: each design can be printed on several products (shirts, mugs…).
-- Colors and sizes now belong to a product. Price = coalesce(product.price_cents, design.price_cents) + size.extra_cents.

create table public.products (
  slug text primary key,              -- also picks the preview in src/components/ProductMockup.tsx
  name text not null,                 -- 'Taza'
  plural text not null,               -- 'Tazas'
  material text not null,             -- 'cerámica', shown as "Lo imprimimos para ti en …"
  price_cents integer check (price_cents >= 0),  -- null: use the price of each design
  is_active boolean not null default true,
  position integer not null default 0
);

insert into public.products (slug, name, plural, material, price_cents, position) values
  ('camiseta', 'Camiseta', 'Camisetas', 'algodón 100%', null, 1),
  ('taza', 'Taza', 'Tazas', 'cerámica', 19900, 2);

alter table public.products enable row level security;
create policy "products: public read active" on public.products
  for select using (is_active or public.is_admin());
create policy "products: admin write" on public.products
  for all using (public.is_admin()) with check (public.is_admin());

-- Everything that exists so far is a shirt.
alter table public.shirt_colors rename to product_colors;
alter table public.product_colors
  add column product text not null default 'camiseta' references public.products (slug);
alter table public.product_colors alter column product drop default;

alter table public.shirt_sizes rename to product_sizes;
alter table public.product_sizes
  add column product text not null default 'camiseta' references public.products (slug);
alter table public.product_sizes alter column product drop default;
alter table public.product_sizes drop constraint shirt_sizes_pkey;
alter table public.product_sizes add primary key (product, code);

alter table public.order_items add column product_name text not null default 'Camiseta';
alter table public.order_items alter column product_name drop default;
