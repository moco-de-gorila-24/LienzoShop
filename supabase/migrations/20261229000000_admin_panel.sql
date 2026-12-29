-- For the admin panel. Row Level Security already lets only admins edit the catalog and the orders.

-- Artwork is uploaded from the browser: only images, up to 20 MB.
update storage.buckets
   set file_size_limit = 20 * 1024 * 1024,
       allowed_mime_types = array['image/png', 'image/webp', 'image/svg+xml']
 where id = 'designs';

-- The panel lists orders by status and date.
create index orders_status_created_idx on public.orders (status, created_at);
