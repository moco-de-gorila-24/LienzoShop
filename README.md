# LienzoShop

Tienda de **camisetas personalizadas** con **React (Vite + TypeScript + Tailwind)**, **Supabase** (Postgres, Auth, Storage, Edge Functions) y **Stripe Checkout**.

Un solo modelo de camiseta. El cliente elige un **diseño del catálogo**, el **color** de la camiseta y la **talla**, y ve una vista previa al momento.
Precio = precio del diseño + extra de la talla (por ejemplo, XXG +$30). Se imprime bajo pedido: no se lleva inventario.

## Cómo funciona

```
Navegador (React)
  ├─ lee diseños, colores, tallas ► Supabase (RLS: solo lo activo)
  ├─ "Pagar" ──► Edge Function create-checkout-session
  │                 ├─ valida diseño, color, talla y precio en la BD
  │                 ├─ crea pedido "pending" + partidas (copia de lo que hay que imprimir)
  │                 └─ crea Checkout Session ──► Stripe
  └─ redirige a Stripe ─► paga ─► vuelve a /checkout/exito
                                   └─ get-order (consulta por session_id)
Stripe ──► Edge Function stripe-webhook (firma verificada)
              ├─ checkout.session.completed / async_payment_succeeded → "paid" + correo al vendedor (Resend)
              ├─ checkout.session.expired / async_payment_failed → "cancelled"
              └─ charge.refunded → "refunded"
```

Los precios del carrito en el navegador solo se muestran; el servidor siempre los vuelve a leer de la base de datos.
Los montos se guardan en centavos (MXN).

## Estructura

```
src/                      React
  pages/                  Home (diseños), DesignPage (personalizador), CartPage, CheckoutSuccess, Login, Account
  components/TeeMockup    Vista previa: foto de la camiseta teñida del color elegido + diseño
  context/                Carrito (localStorage) y sesión
  lib/api.ts              Consultas a Supabase y llamadas a Edge Functions
supabase/
  migrations/             Esquema (designs, shirt_colors, shirt_sizes, orders), RLS, bucket "designs"
  seed.sql                12 diseños, 5 colores y 5 tallas de prueba
public/designs/           SVG de los diseños de prueba
  functions/              create-checkout-session, stripe-webhook, get-order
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

Los correos de inicio de sesión (enlace mágico) en local llegan a Mailpit: http://127.0.0.1:54324

### Hacerte admin

Entra una vez con tu correo y luego, en Studio (http://127.0.0.1:54323) → SQL:
```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where email = 'tu@correo.com');
```
Un admin puede crear y editar diseños, colores, tallas y pedidos (por RLS).

### Agregar un diseño

1. Sube el arte (PNG con fondo transparente o SVG, cuadrado) al bucket `designs` en Studio → Storage.
2. Copia su URL pública e inserta una fila en `designs` con `name`, `slug`, `image_url` y `price_cents`.

Los pedidos pagados guardan la URL del arte, el color y la talla de cada camiseta: es lo que necesitas para imprimir.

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
   npx supabase secrets set RESEND_API_KEY=re_... SELLER_EMAIL=tu@correo.com
   npx supabase functions deploy create-checkout-session
   npx supabase functions deploy get-order
   npx supabase functions deploy stripe-webhook --no-verify-jwt
   ```
3. En Stripe → Developers → Webhooks, agrega el endpoint
   `https://<ref>.supabase.co/functions/v1/stripe-webhook` con los eventos
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`.
   Guarda su `whsec_...` con `npx supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...`.
4. En Supabase → Authentication → URL Configuration, pon tu dominio como *Site URL*.
5. Para OXXO u otros métodos, actívalos en Stripe → Settings → Payment methods (Checkout los muestra solo).
6. Despliega el frontend (Vercel, Netlify, Cloudflare Pages) con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
   Configura el *fallback* de SPA para que todas las rutas sirvan `index.html`.

## Pendientes conocidos

- No se lleva inventario de camisetas lisas: si se acaba un color o talla, desactívalo (`is_active = false`).
- La vista previa usa una foto de archivo, no la camiseta que se vende. Para usar la propia, reemplaza las dos capas de `public/camiseta/`:
  `camiseta-forma.webp` (silueta) y `camiseta-tela.webp` (luces y sombras de la tela, con transparencia).
- No hay panel de administración todavía: se administra desde Supabase Studio.
- El comprador todavía no recibe correo de la tienda (Stripe puede enviar recibos: Settings → Emails).

## Créditos

- Foto de la camiseta: [Grey T-Shirt](https://www.shopify.com/stock-photos/photos/grey-t-shirt), de Shopify Partners en Burst, recortada y recoloreada.
  [Licencia](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved): uso comercial y modificación permitidos; no se puede vender la foto en sí.
