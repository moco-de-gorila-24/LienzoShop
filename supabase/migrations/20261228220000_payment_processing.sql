-- 'pending' is a payment that was started and maybe abandoned. 'processing' is one the customer completed
-- but that still has to be confirmed, such as an OXXO voucher.

alter type public.order_status add value 'processing' after 'pending';

-- Idempotent: a repeated webhook for an order that is already paid does nothing.
create or replace function public.mark_order_paid(
  p_order_id uuid,
  p_payment_intent text,
  p_email text,
  p_shipping_address jsonb,
  p_shipping_cents integer,
  p_total_cents integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_count integer;
begin
  update public.orders
     set status = 'paid',
         stripe_payment_intent_id = p_payment_intent,
         email = coalesce(p_email, email),
         shipping_address = p_shipping_address,
         shipping_cents = coalesce(p_shipping_cents, shipping_cents),
         total_cents = coalesce(p_total_cents, total_cents)
   where id = p_order_id and status in ('pending', 'processing');

  get diagnostics updated_count = row_count;
  return updated_count > 0;
end;
$$;

-- Same limit as before, now also counting payments that are still being confirmed.
create or replace function public.start_order(
  p_user_id uuid,
  p_email text,
  p_currency text,
  p_subtotal_cents integer,
  p_shipping_cents integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('start_order:' || p_user_id::text, 0));

  if (select count(*) from public.orders
       where user_id = p_user_id
         and status in ('pending', 'processing', 'cancelled')
         and created_at > now() - interval '1 hour') >= 10 then
    return null;
  end if;

  insert into public.orders (user_id, email, currency, subtotal_cents, shipping_cents, total_cents)
  values (p_user_id, p_email, p_currency, p_subtotal_cents, p_shipping_cents, p_subtotal_cents + p_shipping_cents)
  returning id into new_id;
  return new_id;
end;
$$;
