-- Private bucket used by documents, expense-claim receipts, and business
-- cards. RLS policies already exist (039_storage_rls.sql). Some upload
-- routes create the bucket on first use; this makes a fresh database
-- ready before that call.
insert into storage.buckets (id, name, public)
values ('user-documents', 'user-documents', false)
on conflict (id) do nothing;
