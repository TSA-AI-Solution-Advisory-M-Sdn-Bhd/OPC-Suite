-- Project Management module

-- ==========================================
-- 1. projects — Core project entity
-- ==========================================
create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sales_order_id uuid references sales_orders(id) on delete set null,
  contact_id uuid references contacts(id) on delete set null,
  title text not null,
  description text,
  project_number text not null,
  status text not null default 'planning'
    check (status in ('planning','active','on_hold','completed','cancelled')),
  priority text not null default 'medium'
    check (priority in ('low','medium','high','critical')),
  start_date date,
  target_end_date date,
  actual_end_date date,
  budget_estimated numeric(15,2) default 0,
  budget_actual numeric(15,2) default 0,
  currency text not null default 'MYR',
  progress int not null default 0 check (progress >= 0 and progress <= 100),
  tags text[] default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index idx_projects_number on projects(user_id, project_number);
create index idx_projects_user on projects(user_id);
create index idx_projects_status on projects(user_id, status);
create index idx_projects_so on projects(sales_order_id);
create index idx_projects_contact on projects(contact_id);

alter table projects enable row level security;
create policy "Users manage own projects"
  on projects for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function update_projects_updated_at()
returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

create trigger trg_projects_updated_at
  before update on projects
  for each row execute function update_projects_updated_at();

-- ==========================================
-- 2. project_members — Team: employees + external contacts
-- ==========================================
create table if not exists project_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  member_type text not null check (member_type in ('employee','contact')),
  employee_id uuid references employees(id) on delete cascade,
  contact_id uuid references contacts(id) on delete cascade,
  role text not null default 'Member',
  is_lead boolean not null default false,
  joined_at timestamptz not null default now()
);

create index idx_project_members_project on project_members(project_id);
create index idx_project_members_user on project_members(user_id);

alter table project_members enable row level security;
create policy "Users manage own project members"
  on project_members for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ==========================================
-- 3. project_milestones — Key checkpoints
-- ==========================================
create table if not exists project_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  title text not null,
  description text,
  due_date date,
  completed_at timestamptz,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create index idx_project_milestones_project on project_milestones(project_id);
create index idx_project_milestones_user on project_milestones(user_id);

alter table project_milestones enable row level security;
create policy "Users manage own project milestones"
  on project_milestones for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ==========================================
-- 4. project_tasks — Task management with kanban
-- ==========================================
create table if not exists project_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  milestone_id uuid references project_milestones(id) on delete set null,
  title text not null,
  description text,
  status text not null default 'todo'
    check (status in ('todo','in_progress','review','done')),
  priority text not null default 'medium'
    check (priority in ('low','medium','high')),
  assignee_type text check (assignee_type in ('employee','contact')),
  assignee_employee_id uuid references employees(id) on delete set null,
  assignee_contact_id uuid references contacts(id) on delete set null,
  start_date date,
  due_date date,
  completed_at timestamptz,
  estimated_hours numeric(8,2),
  sort_order int not null default 0,
  parent_task_id uuid references project_tasks(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_project_tasks_project on project_tasks(project_id);
create index idx_project_tasks_status on project_tasks(user_id, project_id, status);
create index idx_project_tasks_milestone on project_tasks(milestone_id);
create index idx_project_tasks_user on project_tasks(user_id);

alter table project_tasks enable row level security;
create policy "Users manage own project tasks"
  on project_tasks for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function update_project_tasks_updated_at()
returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

create trigger trg_project_tasks_updated_at
  before update on project_tasks
  for each row execute function update_project_tasks_updated_at();

-- ==========================================
-- 5. project_time_entries — Time tracking
-- ==========================================
create table if not exists project_time_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  task_id uuid references project_tasks(id) on delete set null,
  employee_id uuid references employees(id) on delete set null,
  entry_date date not null default current_date,
  hours numeric(6,2) not null check (hours > 0),
  description text,
  billable boolean not null default true,
  created_at timestamptz not null default now()
);

create index idx_project_time_project on project_time_entries(project_id);
create index idx_project_time_user on project_time_entries(user_id);
create index idx_project_time_task on project_time_entries(task_id);

alter table project_time_entries enable row level security;
create policy "Users manage own project time entries"
  on project_time_entries for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ==========================================
-- 6. project_cost_items — Planned/budgeted cost breakdown
-- ==========================================
create table if not exists project_cost_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  category text not null default 'other'
    check (category in ('labor','material','equipment','subcontractor','travel','software','overhead','other')),
  description text not null,
  estimated_amount numeric(15,2) not null default 0,
  actual_amount numeric(15,2) not null default 0,
  supplier_id uuid references suppliers(id) on delete set null,
  purchase_order_id uuid references purchase_orders(id) on delete set null,
  notes text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_project_cost_items_project on project_cost_items(project_id);
create index idx_project_cost_items_user on project_cost_items(user_id);

alter table project_cost_items enable row level security;
create policy "Users manage own project cost items"
  on project_cost_items for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function update_project_cost_items_updated_at()
returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

create trigger trg_project_cost_items_updated_at
  before update on project_cost_items
  for each row execute function update_project_cost_items_updated_at();

-- ==========================================
-- 7. ALTER existing tables — add project_id FK
-- ==========================================

-- journal_entry_lines
alter table journal_entry_lines
  add column if not exists project_id uuid references projects(id) on delete set null;
create index if not exists idx_jel_project on journal_entry_lines(project_id);

-- payment_records
alter table payment_records
  add column if not exists project_id uuid references projects(id) on delete set null;
create index if not exists idx_payments_project on payment_records(project_id);

-- claims
alter table claims
  add column if not exists project_id uuid references projects(id) on delete set null;
create index if not exists idx_claims_project on claims(project_id);

-- purchase_orders
alter table purchase_orders
  add column if not exists project_id uuid references projects(id) on delete set null;
create index if not exists idx_po_project on purchase_orders(project_id);

-- ==========================================
-- 8. Weighted Average Cost — add average_cost to inventory_items
-- ==========================================
alter table inventory_items
  add column if not exists average_cost numeric(15,2) not null default 0;
