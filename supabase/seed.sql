-- Demo catalog for local development (runs on `supabase db reset`).
-- Design images point at /public/designs in the Vite app; real ones go in the "designs" bucket.

insert into public.shirt_colors (name, hex, position) values
  ('Blanco', '#f5f5f4', 1),
  ('Negro', '#1c1917', 2),
  ('Gris jaspe', '#a8a29e', 3),
  ('Azul marino', '#1e3a5f', 4),
  ('Arena', '#e7d8bd', 5);

insert into public.shirt_sizes (code, extra_cents, position) values
  ('CH', 0, 1),
  ('M', 0, 2),
  ('G', 0, 3),
  ('XG', 0, 4),
  ('XXG', 3000, 5);

insert into public.designs (name, slug, description, image_url, price_cents, position) values
  ('Sol de mediodía', 'sol-de-mediodia', 'Un sol radiante en tonos cálidos.', '/designs/sol.svg', 34900, 1),
  ('Montañas', 'montanas', 'Cordillera minimalista al atardecer.', '/designs/montanas.svg', 34900, 2),
  ('Ola', 'ola', 'La gran ola, en líneas simples.', '/designs/ola.svg', 37900, 3),
  ('Cactus', 'cactus', 'Un nopal con mucha actitud.', '/designs/cactus.svg', 32900, 4);
