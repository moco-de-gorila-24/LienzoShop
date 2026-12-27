# LienzoShop

E-commerce con **React (Vite + TypeScript + Tailwind)**, **Supabase** (Postgres, Auth, Storage, Edge Functions) y **Stripe Checkout**.

## Cómo funciona

```
Navegador (React)
  ├─ lee catálogo ───────────────► Supabase (RLS: solo productos activos)
  ├─ "Pagar" ──► Edge Function create-checkout-session
  │                 ├─ valida precios y stock en la BD
  │                 ├─ crea pedido "pending" + partidas
  │                 └─ crea Checkout Session ──► Stripe
  └─ redirige a Stripe ─► paga ─► vuelve a /checkout/exito
                                   └─ get-order (consulta por session_id)
Stripe ──► Edge Function stripe-webhook (firma verificada)
              ├─ checkout.session.completed / async_payment_succeeded → "paid" + descuenta stock
              ├─ checkout.session.expired / async_payment_failed → "cancelled"
              └─ charge.refunded → "refunded"
```

Los precios del carrito en el navegador solo se muestran; el servidor siempre los vuelve a leer de la base de datos.
Los montos se guardan en centavos (MXN).

## Estructura

```
src/                      React
  pages/                  Home, ProductPage, CartPage, CheckoutSuccess, Login, Account
  context/                Carrito (localStorage) y sesión
  lib/api.ts              Consultas a Supabase y llamadas a Edge Functions
supabase/
  migrations/             Esquema, RLS, bucket de imágenes
  seed.sql                Catálogo de prueba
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
Un admin puede crear y editar categorías, productos, variantes, imágenes y pedidos (por RLS).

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

- El stock se valida al iniciar el pago y se descuenta al confirmarse; dos compras simultáneas de la última pieza pueden sobrevender (el stock no baja de 0). Para piezas únicas conviene reservar stock al crear la sesión.
- No hay panel de administración todavía: se administra desde Supabase Studio.
- Faltan correos transaccionales propios (Stripe puede enviar recibos: Settings → Emails).
