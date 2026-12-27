-- ============================================================
-- Storage: repair missing buckets + drop policies for a bucket that never existed
-- ============================================================
-- The code uploads to these three buckets and RLS policies for them already
-- exist on storage.objects, but the bucket rows themselves were never created —
-- so every upload failed with "Bucket not found":
--   products          <- modules/products/views/NewProductView.tsx (4 uses)
--   product-brochures <- app/api/products/[id]/brochures/*
--   payment-slips     <- app/api/sales-orders/[id]/payment-slip/route.ts
--
-- `contacts` is the opposite case: RLS policies reference bucket_id='contacts'
-- but no such bucket exists and no code path uses it (the business-card upload
-- goes to `user-documents`), so the policies are dead leftovers.
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit)
values
  ('products', 'products', false, 10485760),
  ('product-brochures', 'product-brochures', false, 10485760),
  ('payment-slips', 'payment-slips', false, 10485760)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit;

-- Dead policies for a bucket that does not and should not exist.
drop policy if exists "Users read own contact files" on storage.objects;
drop policy if exists "Users upload own contact files" on storage.objects;
drop policy if exists "Users delete own contact files" on storage.objects;