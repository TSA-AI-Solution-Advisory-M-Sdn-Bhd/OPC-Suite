-- =====================================================================
-- 052_user_calendars.sql
--
-- User-owned calendars + manually created events for the unified
-- /dashboard/calendar view. Lets the user maintain Google Calendar–style
-- personal calendars alongside the existing workspace event sources
-- (sales orders, meetings, activities, etc.).
--
-- Two tables, both fully isolated by RLS on auth.uid() = user_id.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. user_calendars: a list of named, color-coded calendars per user
-- ---------------------------------------------------------------------
create table if not exists user_calendars (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null check (length(trim(name)) > 0 and length(name) <= 80),
  color       text not null default '#1a73e8' check (color ~* '^#[0-9a-f]{6}$'),
  is_visible  boolean not null default true,
  is_default  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists idx_user_calendars_user on user_calendars(user_id);

-- One default calendar per user (used as the implicit target for
-- "+ Create event" when the user hasn't picked one yet).
create unique index if not exists uniq_user_calendars_one_default
  on user_calendars(user_id)
  where is_default;

alter table user_calendars enable row level security;

drop policy if exists "Users manage own calendars" on user_calendars;
create policy "Users manage own calendars"
  on user_calendars for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);


-- ---------------------------------------------------------------------
-- 2. user_calendar_events: manually created events on a user calendar
-- ---------------------------------------------------------------------
create table if not exists user_calendar_events (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  calendar_id  uuid not null references user_calendars(id) on delete cascade,
  title        text not null check (length(trim(title)) > 0 and length(title) <= 200),
  description  text,
  location     text,
  start_at     timestamptz not null,
  end_at       timestamptz,
  all_day      boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  -- If both end_at and start_at are set, end must be >= start.
  constraint chk_uce_end_after_start
    check (end_at is null or end_at >= start_at)
);

create index if not exists idx_uce_user_range on user_calendar_events(user_id, start_at);
create index if not exists idx_uce_calendar  on user_calendar_events(calendar_id);

alter table user_calendar_events enable row level security;

drop policy if exists "Users manage own calendar events" on user_calendar_events;
create policy "Users manage own calendar events"
  on user_calendar_events for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);


-- ---------------------------------------------------------------------
-- 3. Auto-update updated_at
-- ---------------------------------------------------------------------
create or replace function update_user_calendars_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_user_calendars_updated_at on user_calendars;
create trigger trg_user_calendars_updated_at
  before update on user_calendars
  for each row execute function update_user_calendars_updated_at();

create or replace function update_user_calendar_events_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_user_calendar_events_updated_at on user_calendar_events;
create trigger trg_user_calendar_events_updated_at
  before update on user_calendar_events
  for each row execute function update_user_calendar_events_updated_at();

-- ─── Formerly 052b_user_calendars_search_path.sql ───
-- The Supabase CLI only runs files named <digits>_name.sql, so it skipped
-- 052b_user_calendars_search_path.sql. Its statements live here now, in the same order as before.

-- Harden the two trigger functions added in 052_user_calendars.sql by
-- pinning search_path = '' (per Supabase database-linter rule 0011).
alter function public.update_user_calendars_updated_at() set search_path = '';
alter function public.update_user_calendar_events_updated_at() set search_path = '';
