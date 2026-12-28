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
  ('Cactus', 'cactus', 'Un nopal con mucha actitud.', '/designs/cactus.svg', 32900, 4),
  ('Ajolote', 'ajolote', 'Un ajolote rosa que siempre está de buenas.', '/designs/ajolote.svg', 37900, 5),
  ('Gato nocturno', 'gato-nocturno', 'Mirada curiosa bajo la luna llena.', '/designs/gato.svg', 34900, 6),
  ('Aguacate', 'aguacate', 'En su punto y con buen corazón.', '/designs/aguacate.svg', 32900, 7),
  ('Taco feliz', 'taco-feliz', 'Con todo, y con una sonrisa.', '/designs/taco.svg', 34900, 8),
  ('Café de la mañana', 'cafe-de-la-manana', 'Primero el café, luego lo demás.', '/designs/cafe.svg', 32900, 9),
  ('Luna sobre el mar', 'luna-sobre-el-mar', 'Una noche tranquila frente al agua.', '/designs/luna.svg', 37900, 10),
  ('Calavera', 'calavera', 'Calaverita de azúcar con flores.', '/designs/calavera.svg', 37900, 11),
  ('Planeta', 'planeta', 'Un planeta con anillos y estrellas.', '/designs/planeta.svg', 34900, 12);
