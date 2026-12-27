-- Service Planning module: service_jobs + service_assignments

create table if not exists service_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sales_order_id uuid references sales_orders(id) on delete set null,
  contact_id uuid references contacts(id) on delete set null,
  title text not null,
  description text,
  service_type text not null default 'other',
  priority text not null default 'normal',
  status text not null default 'draft',
  scheduled_date date,
  scheduled_start time,
  scheduled_end time,
  actual_start timestamptz,
  actual_end timestamptz,
  service_address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_service_jobs_user on service_jobs(user_id);
create index idx_service_jobs_status on service_jobs(user_id, status);
create index idx_service_jobs_date on service_jobs(user_id, scheduled_date);
create index idx_service_jobs_so on service_jobs(sales_order_id);

alter table service_jobs enable row level security;

create policy "Users manage own service jobs"
  on service_jobs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists service_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  service_job_id uuid not null references service_jobs(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete cascade,
  role text not null default 'technician',
  status text not null default 'assigned',
  notes text,
  created_at timestamptz not null default now()
);

create index idx_service_assignments_job on service_assignments(service_job_id);
create index idx_service_assignments_employee on service_assignments(employee_id);
create index idx_service_assignments_user on service_assignments(user_id);

alter table service_assignments enable row level security;

create policy "Users manage own service assignments"
  on service_assignments for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Trigger to auto-update updated_at on service_jobs
create or replace function update_service_jobs_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger trg_service_jobs_updated_at
  before update on service_jobs
  for each row
  execute function update_service_jobs_updated_at();
