-- ============================================================
-- Lock down legacy tables that were created without RLS
-- ============================================================
-- Audit 2026-11-23: these tables are created in 001/008 with no
-- `ENABLE ROW LEVEL SECURITY` anywhere in the migration history.
-- In Supabase, a public-schema table without RLS is readable (and
-- writable) with the anon key that ships to every browser — the
-- affiliates tables hold payout/commission data, the rag chunk
-- tables hold CRM text, and admin_users holds password hashes.
--
-- Every code path that touches these tables already uses the
-- service-role client (getAdminClient), which bypasses RLS, so
-- enabling RLS here cannot break the application. Idempotent.
-- ============================================================

-- ---------- admin-only tables: no client access at all ----------
alter table if exists public.admin_users            enable row level security;
alter table if exists public.admin_notifications    enable row level security;

revoke all on public.admin_users         from anon, authenticated;
revoke all on public.admin_notifications from anon, authenticated;

-- ---------- affiliate tables: owner may read their own rows ----------
alter table if exists public.affiliates            enable row level security;
alter table if exists public.affiliate_referrals   enable row level security;
alter table if exists public.affiliate_payouts     enable row level security;

drop policy if exists "Users read own affiliate" on public.affiliates;
create policy "Users read own affiliate"
  on public.affiliates for select
  using (user_id = auth.uid());

drop policy if exists "Users read own referrals" on public.affiliate_referrals;
create policy "Users read own referrals"
  on public.affiliate_referrals for select
  using (
    referred_user_id = auth.uid()
    or exists (
      select 1 from public.affiliates a
      where a.id = affiliate_referrals.affiliate_id
        and a.user_id = auth.uid()
    )
  );

drop policy if exists "Users read own payouts" on public.affiliate_payouts;
create policy "Users read own payouts"
  on public.affiliate_payouts for select
  using (
    exists (
      select 1 from public.affiliates a
      where a.id = affiliate_payouts.affiliate_id
        and a.user_id = auth.uid()
    )
  );

-- Writes stay server-side (service_role bypasses RLS).
revoke insert, update, delete on public.affiliates          from anon, authenticated;
revoke insert, update, delete on public.affiliate_referrals from anon, authenticated;
revoke insert, update, delete on public.affiliate_payouts   from anon, authenticated;

-- ---------- RAG chunks: embeddings of CRM text, server-only ----------
alter table if exists public.contact_rag_chunks enable row level security;
alter table if exists public.product_rag_chunks enable row level security;

revoke all on public.contact_rag_chunks from anon, authenticated;
revoke all on public.product_rag_chunks from anon, authenticated;

-- ---------- verify ----------
do $$
declare
  t text;
  missing text := '';
begin
  foreach t in array array[
    'admin_users','admin_notifications','affiliates',
    'affiliate_referrals','affiliate_payouts',
    'contact_rag_chunks','product_rag_chunks'
  ] loop
    if exists (select 1 from pg_class c
               join pg_namespace n on n.oid = c.relnamespace
               where n.nspname = 'public' and c.relname = t and c.relkind = 'r'
                 and not c.relrowsecurity) then
      missing := missing || t || ' ';
    end if;
  end loop;
  if missing <> '' then
    raise exception 'RLS still disabled on: %', missing;
  end if;
end $$;
