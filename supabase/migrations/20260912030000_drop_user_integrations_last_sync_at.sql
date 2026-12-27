-- ============================================================
-- Drop the last IMAP-era leftover column
-- ============================================================
-- `last_sync_at` was added by 037_email_imap_sync.sql for a mailbox-sync
-- feature that was never implemented (no IMAP client, no /api/email route,
-- no UI). The email feature has now been retired entirely, so the column is
-- dead: 0 rows, no code reference, no function/trigger/view on it.
--
-- user_integrations itself stays — the Shipping & Tracking module still
-- stores provider 'tracking_api' credentials there.
-- ============================================================

alter table public.user_integrations
  drop column if exists last_sync_at;