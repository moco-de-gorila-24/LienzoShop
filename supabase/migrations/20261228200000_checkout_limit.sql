-- Creates the pending order of a checkout, or returns null when the customer already started
-- 10 payments in the last hour without paying. Counting here, one request at a time per customer,
-- keeps simultaneous requests from getting around the limit.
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
         and status in ('pending', 'cancelled')
         and created_at > now() - interval '1 hour') >= 10 then
    return null;
  end if;

  insert into public.orders (user_id, email, currency, subtotal_cents, shipping_cents, total_cents)
  values (p_user_id, p_email, p_currency, p_subtotal_cents, p_shipping_cents, p_subtotal_cents + p_shipping_cents)
  returning id into new_id;
  return new_id;
end;
$$;

revoke execute on function public.start_order from public, anon, authenticated;
