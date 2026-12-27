-- Add type column to user_notifications for notification category
ALTER TABLE public.user_notifications
  ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'info'
  CHECK (type IN ('info', 'warning', 'success', 'error', 'pos'));
