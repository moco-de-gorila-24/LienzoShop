-- New hosted Supabase projects no longer open the tables in `public` to the API by themselves: each
-- role needs explicit grants. RLS still decides which rows each person can see or change.

-- Catalog: anyone reads it; only admins write to it (RLS, "admin write" policies).
grant select on public.products, public.designs, public.product_colors, public.product_sizes to anon, authenticated;
grant insert, update, delete on public.products, public.designs, public.product_colors, public.product_sizes to authenticated;

-- Customers read their own profile and orders. They can only edit the profile columns granted earlier,
-- and only admins update orders (RLS).
grant select on public.profiles, public.orders, public.order_items to authenticated;
grant update on public.orders to authenticated;

-- Edge Functions (service_role).
grant select, insert, update, delete on
  public.profiles, public.addresses, public.products, public.designs, public.product_colors, public.product_sizes,
  public.orders, public.order_items
to service_role;
grant execute on function public.start_order, public.mark_order_paid to service_role;
