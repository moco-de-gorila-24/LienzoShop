-- Demo catalog for local development (runs on `supabase db reset`).
insert into public.categories (id, name, slug, position) values
  ('00000000-0000-0000-0000-0000000000c1', 'Lienzos', 'lienzos', 1),
  ('00000000-0000-0000-0000-0000000000c2', 'Láminas', 'laminas', 2),
  ('00000000-0000-0000-0000-0000000000c3', 'Accesorios', 'accesorios', 3);

insert into public.products (id, category_id, name, slug, description, images) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1',
   'Atardecer en la costa', 'atardecer-en-la-costa',
   'Impresión en lienzo de algodón con bastidor de madera. Lista para colgar.',
   array['https://picsum.photos/seed/lienzo-atardecer/900/900']),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c1',
   'Bosque en niebla', 'bosque-en-niebla',
   'Lienzo con acabado mate y tintas de pigmento de larga duración.',
   array['https://picsum.photos/seed/lienzo-bosque/900/900']),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c2',
   'Ciudad nocturna', 'ciudad-nocturna',
   'Lámina en papel de algodón de 300 g.',
   array['https://picsum.photos/seed/lamina-ciudad/900/900']),
  ('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c3',
   'Kit de montaje', 'kit-de-montaje',
   'Ganchos, nivel y taquetes para colgar tus cuadros.',
   array['https://picsum.photos/seed/kit-montaje/900/900']);

insert into public.product_variants (product_id, name, sku, price_cents, compare_at_cents, stock, position) values
  ('00000000-0000-0000-0000-0000000000a1', '30 × 40 cm', 'ATA-3040', 64900, null, 12, 1),
  ('00000000-0000-0000-0000-0000000000a1', '50 × 70 cm', 'ATA-5070', 99900, 119900, 6, 2),
  ('00000000-0000-0000-0000-0000000000a2', '30 × 40 cm', 'BOS-3040', 64900, null, 8, 1),
  ('00000000-0000-0000-0000-0000000000a2', '60 × 90 cm', 'BOS-6090', 139900, null, 0, 2),
  ('00000000-0000-0000-0000-0000000000a3', 'A4', 'CIU-A4', 24900, null, 30, 1),
  ('00000000-0000-0000-0000-0000000000a3', 'A3', 'CIU-A3', 34900, null, 20, 2),
  ('00000000-0000-0000-0000-0000000000a4', 'Único', 'KIT-001', 14900, null, 50, 1);
