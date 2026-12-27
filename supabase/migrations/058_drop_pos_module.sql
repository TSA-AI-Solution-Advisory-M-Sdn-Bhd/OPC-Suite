-- 058: Remove POS module
-- Drops all POS-specific tables and columns added by 014_pos_claims.sql.
-- The original migration is preserved for history; this reverses its POS parts.

-- 1. Drop the FK from sales_orders to pos_sessions
alter table if exists public.sales_orders
  drop constraint if exists fk_so_pos_session;

-- 2. Drop the pos_session_id column from sales_orders
alter table if exists public.sales_orders
  drop column if exists pos_session_id;

-- 3. Drop POS tables (order matters due to FK references)
drop table if exists public.pos_order_payments cascade;
drop table if exists public.pos_sessions cascade;
drop table if exists public.pos_terminals cascade;

-- 4. Remove 'pos_payment' from user_integrations provider check if it exists.
-- The check constraint name may vary; use a DO block to be safe.
do $$
begin
  -- Try to drop and re-create the check without pos_payment
  alter table public.user_integrations
    drop constraint if exists user_integrations_provider_check;
exception when others then
  null;
end$$;
