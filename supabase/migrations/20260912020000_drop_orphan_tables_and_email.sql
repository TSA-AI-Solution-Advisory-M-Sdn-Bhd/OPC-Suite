-- ============================================================
-- Remove orphan tables + the retired email (IMAP/SMTP) feature
-- ============================================================
-- Every table dropped here held 0 rows, is referenced by no code path
-- (verified by a repo-wide scan of .from()/.select()/rpc usage across
-- app/, lib/, modules/, components/, scripts/ and supabase/), and is
-- referenced by no function/trigger/view on the database side.
-- ============================================================

-- 1. Dead leftovers from removed/never-shipped features
drop view  if exists public.credit_balance;              -- depends on credit_ledger
drop table if exists public.credit_ledger;
drop table if exists public.assistant_conversations;     -- AI advisor module was removed in 066
drop table if exists public.call_recordings;             -- calls.transcript/recording_url is the live path
drop table if exists public.messages;                    -- support uses support_ticket_messages
drop table if exists public.promo_code_redemptions;      -- redemptions are tracked in Stripe (times_redeemed)
drop table if exists public.restaurant_ticket_items;     -- restaurant/POS experiment, child first
drop table if exists public.restaurant_tickets;
drop table if exists public.restaurant_tables;

-- 2. Email feature retirement
--    email_threads fed the contact-profile "Email Threads" panel; the other
--    three were created by 035/037 but never wired to any UI. Drop children first.
drop table if exists public.email_thread_labels;
drop table if exists public.email_messages;
drop table if exists public.email_labels;
drop table if exists public.email_threads;

-- Stored mailbox credentials for the retired feature. user_integrations itself
-- stays: the tracking module still uses it.
delete from public.user_integrations where provider in ('email_smtp', 'smtp');