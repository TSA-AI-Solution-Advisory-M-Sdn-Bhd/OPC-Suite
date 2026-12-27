-- 039: Storage bucket RLS policies
-- Adds RLS policies for storage buckets that lacked them.

-- user-documents: users can only access their own files (path = user_id/...)
CREATE POLICY "Users can read own documents" ON storage.objects
  FOR SELECT USING (bucket_id = 'user-documents' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can insert own documents" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'user-documents' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can update own documents" ON storage.objects
  FOR UPDATE USING (bucket_id = 'user-documents' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete own documents" ON storage.objects
  FOR DELETE USING (bucket_id = 'user-documents' AND auth.uid()::text = (storage.foldername(name))[1]);

-- product-brochures: users can only access their own brochures
CREATE POLICY "Users can read own brochures" ON storage.objects
  FOR SELECT USING (bucket_id = 'product-brochures' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can insert own brochures" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'product-brochures' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete own brochures" ON storage.objects
  FOR DELETE USING (bucket_id = 'product-brochures' AND auth.uid()::text = (storage.foldername(name))[1]);

-- payment-slips: users can only access their own payment slips
CREATE POLICY "Users can read own payment slips" ON storage.objects
  FOR SELECT USING (bucket_id = 'payment-slips' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can insert own payment slips" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'payment-slips' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete own payment slips" ON storage.objects
  FOR DELETE USING (bucket_id = 'payment-slips' AND auth.uid()::text = (storage.foldername(name))[1]);
