# LienzoShop

Tienda de **camisetas, tazas y platos personalizados** con **React (Vite + TypeScript + Tailwind)**, **Supabase** (Postgres, Storage, Edge Functions) y **Stripe Checkout**.

El cliente elige el **producto**, un **diseño del catálogo**, el **color** y, en camisetas, la **talla**, y ve una vista previa al momento.
Precio = precio del producto (taza: $199, plato: $249) o, si no tiene uno propio, el del diseño (camisetas) + extra de la talla (por ejemplo, XXG +$30). Se imprime bajo pedido: no se lleva inventario.

## Cómo funciona

```
Navegador (React)
  ├─ catálogo, Mi cuenta y Administrar ──► API (server/, en Vercel) ─► Drizzle ─► Postgres de Supabase (con RLS)
  ├─ entra y crea cuenta ─────────────────► API ─► cookie de sesión (HttpOnly)
  ├─ sube el arte (admin) ────────────────► Storage de Supabase, con un permiso de la API para ese archivo
  ├─ "Pagar" (pide entrar a la cuenta) ──► API ─► Edge Function create-checkout-session
  │                 ├─ solo acepta a la API (API_SECRET), que ya revisó la sesión
  │                 ├─ valida producto, diseño, color, talla y precio en la BD
  │                 ├─ crea pedido "pending" + partidas (copia de lo que hay que imprimir)
  │                 └─ crea Checkout Session ──► Stripe
  └─ /pagar, nuestra página: dirección, tarjeta y resumen ─► Stripe cobra ─► /checkout/exito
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
  pages/                  Home (diseños), DesignPage (personalizador), CartPage, Payment, CheckoutSuccess, Login, Account
  pages/account/          Secciones de Mi cuenta: pedidos, datos, direcciones y tarjetas
  pages/admin/            Panel de administración: pedidos, diseños y productos
  components/ProductMockup  Vista previa: foto del producto teñida del color elegido + diseño
  components/Navigation   Toda la navegación: barra lateral en PC, barra inferior en teléfono
  context/                Carrito (localStorage) y sesión
  lib/http.ts             Llamadas a la API (el navegador agrega la cookie de sesión)
  lib/api.ts              Lo que pide la tienda a la API y a las Edge Functions
  lib/admin.ts            Lo que solo puede hacer un admin
server/                   API con Hono y Drizzle
  app.ts                  Rutas, permisos y validación de lo que manda el navegador
  customDesigns.ts        Diseños que suben los clientes y su aprobación
  auth.ts                 Cuentas, sesiones y recuperación de contraseña
  schema.ts               Las tablas para Drizzle: si cambias una migración, cámbialo también aquí
  db.ts                   Conexión; cada consulta usa el rol del cliente para que RLS siga aplicando
api/index.ts              Entrada de la API en Vercel
tests/                    Pruebas de la API, las cuentas y sus permisos, en un Postgres en memoria (npm test)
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
2. **Variables del frontend:** copia `.env.example` a `.env.local` y pega la URL, la `anon key` y la `service_role key` (`npx supabase status -o env`).
   En `API_SECRET` pon un texto largo al azar, por ejemplo el de `node -e "console.log(crypto.randomBytes(32).toString('hex'))"`.
3. **Stripe:** crea una cuenta en https://dashboard.stripe.com (modo prueba) y copia la *secret key* `sk_test_...` y la *publishable key* `pk_test_...`.
   La `pk_test_...` va en `VITE_STRIPE_PUBLISHABLE_KEY`, en `.env.local`; la secreta, en el paso 5.
4. **Webhooks en local** (en otra terminal):
   ```sh
   stripe login
   npm run stripe:listen     # imprime whsec_...
   ```
5. **Variables de las funciones:** copia `supabase/functions/.env.example` a `supabase/functions/.env` y llena `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` y `API_SECRET` (el mismo de `.env.local`).
   Para recibir un correo por cada venta, llena también `RESEND_API_KEY` y `SELLER_EMAIL` (el correo de tu cuenta de [Resend](https://resend.com)).
6. **Funciones y frontend** (dos terminales más):
   ```sh
   npm run functions:serve
   npm run dev               # http://localhost:5173
   ```
7. Compra con la tarjeta de prueba `4242 4242 4242 4242`, cualquier fecha futura y cualquier CVC.

### Cuentas

Los clientes entran con correo y contraseña (mínimo 8 caracteres, con letras y números), y la cuenta se crea sin confirmar el correo.
Si olvidan la contraseña, en `/recuperar` piden un enlace por correo para poner otra. Este correo y los de diseños de clientes los envía la API; los de pedidos, las Edge Functions.
En local no sale a internet: llega a Mailpit, http://127.0.0.1:54324

Todo esto lo hace la API (`server/auth.ts`), sin Supabase Auth. Las cuentas y sesiones están en el esquema `private` de la base de datos, que Supabase no publica:

- La contraseña se guarda con bcrypt. De cada sesión y enlace solo se guarda el hash, así que leer la tabla no sirve para entrar.
- La sesión es una cookie `HttpOnly` que JavaScript no puede leer. Dura 30 días y se renueva con el uso. Cambiar la contraseña cierra las demás.
- 10 contraseñas incorrectas bloquean esa cuenta 15 minutos. También hay límite por IP y de correos de recuperación.

Un captcha (Cloudflare Turnstile) evita que un programa adivine contraseñas. La API lo exige al entrar, crear cuenta y recuperar la contraseña.
En local usa las claves públicas de prueba de Cloudflare, que siempre aprueban.

Las tarjetas las guarda Stripe, ligadas a `profiles.stripe_customer_id`: aquí nunca se escriben ni se almacenan.
La página de pago es nuestra (`src/pages/Payment.tsx`). Solo las casillas de la tarjeta son de Stripe (Payment Element), con los colores de la tienda.
Al pagar se elige una de las direcciones de la cuenta, o se agrega otra ahí mismo.

### Correos al cliente

El de compra sale al confirmarse el pago; el de envío, cuando el pedido se marca como enviado. Cada uno sale una sola vez.
En local llegan a Mailpit, http://127.0.0.1:54324. El de venta para ti sí sale por Resend.

### Hacerte admin

Crea tu cuenta en la tienda y luego, en Studio (http://127.0.0.1:54323) → SQL:
```sql
update public.profiles set is_admin = true
where id = (select id from private.users where email = 'tu@correo.com');
```
Cierra y abre la tienda: aparece **Administrar** (`/admin`). Los permisos los revisan la API y la base de datos (RLS), no el navegador.

- **Pedidos:** qué falta por enviar, con la dirección, el arte para imprimir y los datos de contacto. Al marcarlo como enviado, con su guía si la tienes, el cliente recibe un correo.
  Los reembolsos se hacen en Stripe y el pedido se actualiza solo.
- **Diseños:** agregar, editar y ocultar. El arte debe ser cuadrado y con fondo transparente (PNG, WebP o SVG).
- **De clientes:** aprobar o rechazar los diseños que suben los clientes (abajo).
- **Productos:** precios, también con un diseño del cliente, y qué colores y tallas se venden.

### Diseños de los clientes

En `/personalizar` el cliente sube un PNG o SVG de hasta 20 MB y lo ve sobre el producto. No puede comprarlo hasta que lo apruebes en **Administrar → De clientes**; si lo rechazas, recibe el motivo por correo.

- Los archivos van al bucket privado `custom-designs`, que crea la migración. Solo los ven su dueño y los admins, con enlaces que vencen (`server/customDesigns.ts`).
- La API revisa que el archivo sea de verdad un PNG o SVG. La función de pago vuelve a revisar que esté aprobado y sea de quien compra.
- Límites por cliente: 10 diseños en revisión y 20 subidas al día.
- Un diseño que ya está en un pedido no se puede eliminar, porque hay que imprimirlo.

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
   npx supabase db push --remote --include-seed   # --include-seed (catálogo de prueba): solo la primera vez
   ```
2. Secretos y funciones:
   ```sh
   npx supabase secrets set STRIPE_SECRET_KEY=sk_live_... SITE_URL=https://tu-dominio.com API_SECRET=...
   npx supabase secrets set RESEND_API_KEY=re_... SELLER_EMAIL=tu@correo.com EMAIL_FROM="LienzoShop <ventas@tu-dominio.com>"
   npx supabase functions deploy create-checkout-session --no-verify-jwt
   npx supabase functions deploy get-order
   npx supabase functions deploy cards --no-verify-jwt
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
4. En Supabase → Authentication → Sign In / Providers, apaga *Allow new users to sign up* y el proveedor *Email*: las cuentas las lleva la API.
   Captcha: crea un widget en Cloudflare → Turnstile con tu dominio. Usarás su *site key* y su *secret key* en el paso 6.
5. Para OXXO u otros métodos, actívalos en Stripe → Settings → Payment methods (Checkout los muestra solo).
   Para Apple Pay, Google Pay y Link, registra también tu dominio en Settings → Payment method domains.
6. Despliega el frontend en Vercel: importa el repositorio y agrega `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_STRIPE_PUBLISHABLE_KEY` (`pk_live_...`) y `VITE_TURNSTILE_SITE_KEY` antes de desplegar.
   Agrega también `DATABASE_URL`, sin `VITE_` porque es secreta: Supabase → Connect → Transaction pooler, con tu contraseña de la base de datos. La usa la API.
   Y estas, también secretas: `SITE_URL` (`https://tu-dominio.com`), `API_SECRET` (el mismo del paso 2), `SUPABASE_SERVICE_ROLE_KEY`, `TURNSTILE_SECRET_KEY`, `RESEND_API_KEY`, `EMAIL_FROM` y `SELLER_EMAIL` (a quien avisar de un diseño por aprobar).
   `vercel.json` ya hace que todas las rutas sirvan `index.html`. Si cambias una variable, vuelve a desplegar: se guardan al compilar.

### Si la tienda ya usaba Supabase Auth

La migración `own_auth` copia las cuentas con su contraseña; los clientes solo tienen que volver a entrar.
La versión anterior no funciona con las funciones nuevas, ni al revés: haz estos pasos seguidos, en un momento con pocas ventas.

1. Agrega las variables nuevas en Vercel (paso 6) y `API_SECRET` en Supabase (paso 2).
2. `npx supabase db push --remote`, sin `--include-seed`.
3. Despliega `create-checkout-session` y `cards` (paso 2) y la tienda en Vercel.
4. Apaga los registros y el proveedor *Email* en Supabase (paso 4).
5. Cuando compruebes que todos pueden entrar, cierra las sesiones viejas en el SQL Editor: `delete from auth.sessions;`

### Si la tienda ya mandaba a la página de Stripe para pagar

Agrega `VITE_STRIPE_PUBLISHABLE_KEY` en Vercel y luego despliega, seguidas, la función `create-checkout-session` (paso 2) y la tienda: una versión no funciona con la otra.

## Pendientes conocidos

- No se lleva inventario de camisetas, tazas ni platos lisos: si se acaba un color o talla, apágalo en Administrar → Productos.
- La vista previa usa fotos de archivo, no los productos que se venden. Para usar las propias, reemplaza las dos capas de `public/camiseta/` y `public/taza/`:
  `*-forma.webp` (silueta) y `camiseta-tela.webp` / `taza-luz.webp` (luces y sombras, con transparencia).
  Las del plato (`public/plato/`) son un dibujo, no una foto.
- La migración `plates` deja los platos apagados: en producción, agrega sus colores y su tamaño en Administrar → Productos, revisa el precio y enciéndelos.

## Créditos

- Foto de la camiseta: [Grey T-Shirt](https://www.shopify.com/stock-photos/photos/grey-t-shirt), de Shopify Partners en Burst, recortada y recoloreada.
  [Licencia](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved): uso comercial y modificación permitidos; no se puede vender la foto en sí.
- Foto de la taza: [White ceramic mug](https://unsplash.com/photos/JnymxncvrrY), de [@mamabirdphoto](https://unsplash.com/@mamabirdphoto) en Unsplash, recortada y recoloreada.
  [Licencia](https://unsplash.com/license): uso comercial permitido; no se puede vender la foto sin modificarla de forma importante.
