-- Emails the customer when their order becomes 'fulfilled', no matter where it is changed from.
-- The database only calls the order-shipped function, which writes and sends the email.

create extension if not exists pg_net with schema extensions;

alter table public.orders
  add column shipping_carrier text check (char_length(shipping_carrier) <= 60),   -- 'Estafeta'; optional
  add column tracking_number text check (char_length(tracking_number) <= 60),     -- optional
  add column shipped_email_at timestamptz;  -- set by order-shipped, so the email goes out only once

create or replace function public.notify_order_shipped()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_url text;
begin
  -- In production this secret holds the project's URL. Without it, the address of the local Supabase.
  select decrypted_secret into base_url from vault.decrypted_secrets where name = 'project_url';
  perform net.http_post(
    url := coalesce(base_url, 'http://kong:8000') || '/functions/v1/order-shipped',
    body := jsonb_build_object('order_id', new.id),
    timeout_milliseconds := 15000
  );
  return null;
exception when others then
  -- An email problem must not stop the order from being updated.
  raise warning 'Shipping email for order % not requested: %', new.id, sqlerrm;
  return null;
end;
$$;

revoke execute on function public.notify_order_shipped from public, anon, authenticated;

create trigger orders_shipped after update of status on public.orders
  for each row when (new.status = 'fulfilled' and old.status is distinct from 'fulfilled')
  execute function public.notify_order_shipped();
