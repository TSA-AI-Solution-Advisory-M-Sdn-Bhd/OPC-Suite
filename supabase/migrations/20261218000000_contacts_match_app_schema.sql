-- The app stores a contact's display name in contacts.name, together with
-- title, city, state, country, website, notes, source, date_of_birth and
-- industry (see types/database.ts, generated from the hosted schema).
-- 001_initial_schema created first_name / last_name instead, and no later
-- migration added these columns, so on a database built from migrations
-- alone every contact create, edit and every contacts(name) embed failed.
--
-- Safe on a database that already has these columns: every step is
-- conditional. The old first_name / last_name columns are kept, not dropped.

alter table public.contacts
  add column if not exists name          text,
  add column if not exists title         text,
  add column if not exists city          text,
  add column if not exists state         text,
  add column if not exists country       text,
  add column if not exists website       text,
  add column if not exists notes         text,
  add column if not exists source        text,
  add column if not exists date_of_birth date,
  add column if not exists industry      text;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'contacts' and column_name = 'first_name'
  ) then
    update public.contacts
      set name = nullif(trim(concat_ws(' ', first_name, last_name)), '')
      where name is null;
    -- The app never writes first_name, so it can no longer be required.
    alter table public.contacts alter column first_name drop not null;
  end if;
end $$;

update public.contacts
  set name = coalesce(nullif(trim(email), ''), 'Unnamed contact')
  where name is null or trim(name) = '';

alter table public.contacts alter column name set not null;

-- 001 made address a jsonb defaulting to '{}'; the app treats it as the
-- legacy single-line text address, and rendering '{}' crashed the profile.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'contacts'
      and column_name = 'address' and data_type = 'jsonb'
  ) then
    alter table public.contacts alter column address drop default;
    alter table public.contacts alter column address type text using (
      case
        when address is null or address = '{}'::jsonb or address = 'null'::jsonb then null
        when jsonb_typeof(address) = 'string' then address #>> '{}'
        else address::text
      end
    );
  end if;
end $$;

-- The contact profile embeds contact_documents, which exists in the hosted
-- schema but was never created by a migration (the profile page 404'd).
create table if not exists public.contact_documents (
  id          uuid primary key default gen_random_uuid(),
  contact_id  uuid not null references public.contacts(id) on delete cascade,
  file_name   text not null,
  file_type   text not null,
  file_url    text not null,
  file_size   bigint,
  created_at  timestamptz not null default now()
);

create index if not exists idx_contact_documents_contact on public.contact_documents(contact_id);

alter table public.contact_documents enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'contact_documents'
      and policyname = 'Users manage own contact documents'
  ) then
    create policy "Users manage own contact documents"
      on public.contact_documents for all
      using (contact_id in (select id from public.contacts where user_id = auth.uid()))
      with check (contact_id in (select id from public.contacts where user_id = auth.uid()));
  end if;
end $$;

notify pgrst, 'reload schema';
