-- ============================================================
-- admin_api_keys — repair missing table
-- ============================================================
-- Declared in 001_initial_schema.sql but never applied to the remote project,
-- so GET/POST/PATCH/DELETE on /api/admin/api-keys fails with
-- PostgREST "relation public.admin_api_keys does not exist".
--
-- Note: created_by holds the Supabase auth user id (public.admin_users does not
-- exist in this project), so no FK is declared here.
-- ============================================================

create table if not exists public.admin_api_keys (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  key_prefix text not null,
  key_hash text not null,
  created_by uuid,
  last_used timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists admin_api_keys_key_hash_idx
  on public.admin_api_keys (key_hash);

create index if not exists admin_api_keys_created_at_idx
  on public.admin_api_keys (created_at desc);

-- Server-side only: every caller goes through the service-role admin client in
-- app/api/admin/api-keys/route.ts, which bypasses RLS. No anon/authenticated
-- policy is intentional.
alter table public.admin_api_keys enable row level security;
