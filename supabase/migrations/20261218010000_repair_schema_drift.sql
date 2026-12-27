-- Columns the app reads and writes that exist in the hosted schema
-- (types/database.ts) but that no migration ever created. On a database
-- built from migrations alone, these routes failed: leads, deal stages and
-- close dates, the activity status filter, meeting and call history on the
-- contact profile, product photos and specs, POS dining fields on sales
-- orders, and fixed-asset disposal.
--
-- Every step is conditional, so this is a no-op where the columns already
-- exist. Old columns are kept; where an old column holds the same fact under
-- another name, its values are copied into the new one.

-- ─── leads ───────────────────────────────────────────────────────────────
alter table public.leads
  add column if not exists first_name  text,
  add column if not exists last_name   text,
  add column if not exists email       text,
  add column if not exists phone       text,
  add column if not exists company     text,
  add column if not exists score       integer,
  add column if not exists tags        text[],
  add column if not exists assigned_to uuid references auth.users(id) on delete set null;

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'leads' and column_name = 'title') then
    update public.leads set first_name = title where first_name is null;
    -- The app never writes title.
    alter table public.leads alter column title drop not null;
  end if;
end $$;

-- ─── pipelines, stages, deals ────────────────────────────────────────────
alter table public.deals
  add column if not exists description         text,
  add column if not exists expected_close_date date,
  add column if not exists pipeline_id         uuid references public.pipelines(id) on delete set null,
  add column if not exists stage_id            uuid references public.pipeline_stages(id) on delete set null;

do $$
declare
  r record;
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'deals' and column_name = 'pipeline_stage_id') then
    update public.deals set stage_id = pipeline_stage_id where stage_id is null;
  end if;
  -- A second foreign key from deals to pipeline_stages makes every
  -- deals → pipeline_stages embed ambiguous, so those queries fail. The app
  -- only uses stage_id; keep the legacy column but not its foreign key.
  for r in
    select c.conname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = 'public.deals'::regclass and c.contype = 'f' and a.attname = 'pipeline_stage_id'
  loop
    execute format('alter table public.deals drop constraint %I', r.conname);
  end loop;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'deals' and column_name = 'close_date') then
    update public.deals set expected_close_date = close_date where expected_close_date is null;
  end if;
end $$;

-- Settings → Pipeline keeps one "default <type>" pipeline per user and type.
-- Give stages saved before that existed their parent pipeline.
insert into public.pipelines (user_id, name)
select distinct s.user_id, 'default ' || s.type
from public.pipeline_stages s
where s.pipeline_id is null and s.user_id is not null and s.type is not null
on conflict (user_id, name) do nothing;

update public.pipeline_stages s
set pipeline_id = p.id
from public.pipelines p
where s.pipeline_id is null and p.user_id = s.user_id and p.name = 'default ' || s.type;

update public.pipeline_stages set position = order_index
where position = 0 and order_index is not null and order_index <> 0;

-- ─── activities ──────────────────────────────────────────────────────────
alter table public.activities
  add column if not exists scheduled_at timestamptz,
  add column if not exists status       text not null default 'pending';

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'activities' and column_name = 'completed') then
    update public.activities set status = 'completed'
    where completed is true and status = 'pending';
  end if;
end $$;

-- ─── meetings and calls (contact profile history) ────────────────────────
alter table public.meetings
  add column if not exists started_at timestamptz,
  add column if not exists ended_at   timestamptz,
  add column if not exists transcript text;

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'meetings' and column_name = 'start_time') then
    update public.meetings set started_at = start_time where started_at is null;
    update public.meetings set ended_at = end_time where ended_at is null;
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'meetings' and column_name = 'title') then
    alter table public.meetings alter column title drop not null;
  end if;
end $$;

alter table public.calls add column if not exists transcript text;
alter table public.calls alter column phone_number drop not null;

-- ─── products ────────────────────────────────────────────────────────────
alter table public.products
  add column if not exists photos         text[] not null default '{}',
  add column if not exists documents      text[] not null default '{}',
  add column if not exists specifications text;

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'products' and column_name = 'images') then
    update public.products set photos = images
    where photos = '{}' and images is not null and cardinality(images) > 0;
  end if;
end $$;

-- ─── sales orders (POS dining) ───────────────────────────────────────────
alter table public.sales_orders
  add column if not exists dining_mode text,
  add column if not exists guest_count integer,
  add column if not exists table_code  text;

-- ─── fixed assets ────────────────────────────────────────────────────────
alter table public.fixed_assets
  add column if not exists disposed_date   date,
  add column if not exists disposed_amount numeric;

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'fixed_assets' and column_name = 'disposal_date') then
    update public.fixed_assets set disposed_date = disposal_date where disposed_date is null;
    update public.fixed_assets set disposed_amount = disposal_price where disposed_amount is null;
  end if;
end $$;

-- ─── recurring expenses ──────────────────────────────────────────────────
-- Optional in the hosted schema and in the UI.
alter table public.recurring_expenses alter column next_due_date drop not null;

notify pgrst, 'reload schema';
