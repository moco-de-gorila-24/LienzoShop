-- Demo catalog for local development (runs on `supabase db reset`).
-- Design images point at /public/designs in the Vite app; real ones go in the "designs" bucket.

insert into public.product_colors (product, name, hex, position) values
  ('camiseta', 'Blanco', '#f5f5f4', 1),
  ('camiseta', 'Negro', '#1c1917', 2),
  ('camiseta', 'Gris jaspe', '#a8a29e', 3),
  ('camiseta', 'Azul marino', '#1e3a5f', 4),
  ('camiseta', 'Arena', '#e7d8bd', 5),
  ('taza', 'Blanco', '#f5f5f4', 1),
  ('taza', 'Negro', '#1c1917', 2),
  ('taza', 'Azul marino', '#1e3a5f', 3),
  ('taza', 'Rojo', '#b91c1c', 4),
  ('plato', 'Blanco', '#f5f5f4', 1),
  ('plato', 'Negro', '#1c1917', 2),
  ('plato', 'Azul marino', '#1e3a5f', 3),
  ('plato', 'Arena', '#e7d8bd', 4);

insert into public.product_sizes (product, code, extra_cents, position) values
  ('camiseta', 'CH', 0, 1),
  ('camiseta', 'M', 0, 2),
  ('camiseta', 'G', 0, 3),
  ('camiseta', 'XG', 0, 4),
  ('camiseta', 'XXG', 3000, 5),
  ('taza', '15 oz', 0, 1),
  ('plato', '25 cm', 0, 1);

update public.products set is_active = true where slug = 'plato';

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
