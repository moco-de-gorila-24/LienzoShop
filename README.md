# LienzoShop

Tienda de **camisetas y tazas personalizadas** con **React (Vite + TypeScript + Tailwind)**, **Supabase** (Postgres, Auth, Storage, Edge Functions) y **Stripe Checkout**.

El cliente elige el **producto**, un **diseño del catálogo**, el **color** y, en camisetas, la **talla**, y ve una vista previa al momento.
Precio = precio del producto (taza: $199) o, si no tiene uno propio, el del diseño (camisetas) + extra de la talla (por ejemplo, XXG +$30). Se imprime bajo pedido: no se lleva inventario.

## Cómo funciona

```
Navegador (React)
  ├─ lee productos, diseños, colores, tallas ► Supabase (RLS: solo lo activo)
  ├─ "Pagar" (pide entrar a la cuenta) ──► Edge Function create-checkout-session
  │                 ├─ exige sesión iniciada (si no, 401)
  │                 ├─ valida producto, diseño, color, talla y precio en la BD
  │                 ├─ crea pedido "pending" + partidas (copia de lo que hay que imprimir)
  │                 └─ crea Checkout Session ──► Stripe
  └─ redirige a Stripe ─► paga ─► vuelve a /checkout/exito
                                   └─ get-order (consulta por session_id)
Stripe ──► Edge Function stripe-webhook (firma verificada)
              ├─ checkout.session.completed / async_payment_succeeded → "paid" + correo al vendedor y al cliente
              ├─ checkout.session.completed sin confirmar (OXXO) → "processing"
              ├─ checkout.session.expired / async_payment_failed → "cancelled"
              └─ charge.refunded → "refunded"
Pedido pasa a "fulfilled" ──► Edge Function order-shipped ─► correo de envío al cliente
```

Los precios del carrito en el navegador solo se muestran; el servidor siempre los vuelve a leer de la base de datos.
Cada cliente puede iniciar hasta 10 pagos por hora sin terminarlos (función `start_order`).
El cliente no ve los pedidos "pending" (se salió sin pagar); sí ve los "processing" como "Pago en proceso".
Los montos se guardan en centavos (MXN).

## Estructura

```
src/                      React
  pages/                  Home (diseños), DesignPage (personalizador), CartPage, CheckoutSuccess, Login, Account
  pages/account/          Secciones de Mi cuenta: pedidos, datos, direcciones y tarjetas
  components/ProductMockup  Vista previa: foto del producto teñida del color elegido + diseño
  components/Navigation   Toda la navegación: barra lateral en PC, barra inferior en teléfono
  context/                Carrito (localStorage) y sesión
  lib/api.ts              Consultas a Supabase y llamadas a Edge Functions
supabase/
  migrations/             Esquema (products, designs, product_colors, product_sizes, orders), RLS, bucket "designs"
  seed.sql                12 diseños, y los colores y tallas de cada producto, de prueba
public/designs/           SVG de los diseños de prueba
  functions/              create-checkout-session, stripe-webhook, get-order, cards, order-shipped
```

## Requisitos

- Node 20+
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (para Supabase local)
- [Stripe CLI](https://docs.stripe.com/stripe-cli) (para recibir webhooks en local)

## Desarrollo local

1. **Supabase local**
   ```sh
   npm install
   npx supabase start        # imprime API URL y anon key
   npx supabase db reset     # aplica migraciones + seed
   ```
2. **Variables del frontend:** copia `.env.example` a `.env.local` y pega la URL y la `anon key`.
3. **Stripe:** crea una cuenta en https://dashboard.stripe.com (modo prueba) y copia la *secret key* `sk_test_...`.
4. **Webhooks en local** (en otra terminal):
   ```sh
   stripe login
   npm run stripe:listen     # imprime whsec_...
   ```
5. **Variables de las funciones:** copia `supabase/functions/.env.example` a `supabase/functions/.env` y llena `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET`.
   Para recibir un correo por cada venta, llena también `RESEND_API_KEY` y `SELLER_EMAIL` (el correo de tu cuenta de [Resend](https://resend.com)).
6. **Funciones y frontend** (dos terminales más):
   ```sh
   npm run functions:serve
   npm run dev               # http://localhost:5173
   ```
7. Compra con la tarjeta de prueba `4242 4242 4242 4242`, cualquier fecha futura y cualquier CVC.

### Cuentas

Los clientes entran con correo y contraseña (mínimo 8 caracteres, con letras y números), y la cuenta se crea sin confirmar el correo.
Si olvidan la contraseña, en `/recuperar` piden un enlace por correo para poner otra. Es el único correo que envía el inicio de sesión.
En local no sale a internet: llega a Mailpit, http://127.0.0.1:54324

Un captcha (Cloudflare Turnstile) evita que un programa adivine contraseñas. Supabase lo exige al entrar, crear cuenta y recuperar la contraseña.
En local usa las claves públicas de prueba de Cloudflare, que siempre aprueban.

Las tarjetas las guarda Stripe, ligadas a `profiles.stripe_customer_id`: aquí nunca se escriben ni se almacenan.
La dirección principal se copia a Stripe al pagar, para que aparezca ya escrita.

### Marcar un pedido como enviado

En Studio → Table Editor → `orders`, llena si quieres `shipping_carrier` (paquetería) y `tracking_number` (guía), y cambia `status` a `fulfilled`.
El cliente recibe el correo de envío una sola vez. Llena la guía antes o al mismo tiempo que el estado: después ya no se incluye.

En local, los correos del cliente (compra y envío) llegan a Mailpit, http://127.0.0.1:54324. El de venta para ti sí sale por Resend.

### Hacerte admin

Crea tu cuenta en la tienda y luego, en Studio (http://127.0.0.1:54323) → SQL:
```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where email = 'tu@correo.com');
```
Un admin puede crear y editar productos, diseños, colores, tallas y pedidos (por RLS).

### Agregar un diseño

1. Sube el arte (PNG con fondo transparente o SVG, cuadrado) al bucket `designs` en Studio → Storage.
2. Copia su URL pública e inserta una fila en `designs` con `name`, `slug`, `image_url` y `price_cents`.

El diseño aparece solo en todos los productos.

### Agregar otro producto (por ejemplo, bolsas)

1. Inserta una fila en `products`. Deja `price_cents` vacío para usar el precio de cada diseño, o pon uno fijo.
2. Agrega sus colores en `product_colors` y al menos una talla en `product_sizes` (si es una sola, la tienda no la pregunta).
3. Agrega las dos capas de su foto en `public/` y regístralas en `src/components/ProductMockup.tsx` con el mismo `slug`.

Los pedidos pagados guardan el producto, la URL del arte, el color y la talla de cada pieza: es lo que necesitas para imprimir.

## Producción

1. Crea un proyecto en https://supabase.com y enlázalo:
   ```sh
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase db push
   ```
2. Secretos y funciones:
   ```sh
   npx supabase secrets set STRIPE_SECRET_KEY=sk_live_... SITE_URL=https://tu-dominio.com
   npx supabase secrets set RESEND_API_KEY=re_... SELLER_EMAIL=tu@correo.com EMAIL_FROM="LienzoShop <ventas@tu-dominio.com>"
   npx supabase functions deploy create-checkout-session
   npx supabase functions deploy get-order
   npx supabase functions deploy cards
   npx supabase functions deploy stripe-webhook --no-verify-jwt
   npx supabase functions deploy order-shipped --no-verify-jwt
   ```
   Para que los clientes reciban sus correos, verifica tu dominio en Resend y úsalo en `EMAIL_FROM`.
   Para el correo de envío, guarda la URL del proyecto en el SQL Editor:
   ```sql
   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
   ```
3. En Stripe → Developers → Webhooks, agrega el endpoint
   `https://<ref>.supabase.co/functions/v1/stripe-webhook` con los eventos
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`.
   Guarda su `whsec_...` con `npx supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...`.
4. En Supabase → Authentication → URL Configuration, pon tu dominio como *Site URL*.
   En Authentication → Sign In / Providers → Email, desactiva *Confirm email* y pide contraseñas de 8 caracteres con letras y números.
   Para recuperar contraseñas: agrega `https://tu-dominio.com/nueva-contrasena` a *Redirect URLs*, configura un SMTP propio en Authentication → Emails
   y pega ahí `supabase/templates/recuperar.html` en *Reset password*.
   Captcha: crea un widget en Cloudflare → Turnstile con tu dominio. Su *site key* va en `VITE_TURNSTILE_SITE_KEY` y su *secret key* en Authentication → Attack Protection.
   No uses `supabase config push`: activaría en producción el captcha de prueba, que deja pasar a cualquiera.
5. Para OXXO u otros métodos, actívalos en Stripe → Settings → Payment methods (Checkout los muestra solo).
6. Despliega el frontend (Vercel, Netlify, Cloudflare Pages) con `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y `VITE_TURNSTILE_SITE_KEY`.
   Configura el *fallback* de SPA para que todas las rutas sirvan `index.html`.

## Pendientes conocidos

- No se lleva inventario de camisetas ni tazas lisas: si se acaba un color o talla, desactívalo (`is_active = false`).
- La vista previa usa fotos de archivo, no los productos que se venden. Para usar las propias, reemplaza las dos capas de `public/camiseta/` y `public/taza/`:
  `*-forma.webp` (silueta) y `camiseta-tela.webp` / `taza-luz.webp` (luces y sombras, con transparencia).
- No hay panel de administración todavía: se administra desde Supabase Studio.

## Créditos

- Foto de la camiseta: [Grey T-Shirt](https://www.shopify.com/stock-photos/photos/grey-t-shirt), de Shopify Partners en Burst, recortada y recoloreada.
  [Licencia](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved): uso comercial y modificación permitidos; no se puede vender la foto en sí.
- Foto de la taza: [White ceramic mug](https://unsplash.com/photos/JnymxncvrrY), de [@mamabirdphoto](https://unsplash.com/@mamabirdphoto) en Unsplash, recortada y recoloreada.
  [Licencia](https://unsplash.com/license): uso comercial permitido; no se puede vender la foto sin modificarla de forma importante.
