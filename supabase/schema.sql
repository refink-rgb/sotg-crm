-- ============================================================
-- SOTG Salon CRM - Database Schema
-- Run this entire file in the Supabase SQL Editor
-- ============================================================

-- Branches
create table public.branches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text,
  created_at timestamptz default now()
);

-- User-branch assignments (links auth users to branches)
create table public.user_branches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  branch_id uuid references public.branches(id) on delete cascade not null,
  is_owner boolean default false,
  unique(user_id, branch_id)
);

-- Customers
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete cascade not null,
  name text not null,
  phone text,
  location text,
  created_at timestamptz default now(),
  last_visit_at timestamptz
);

-- Employees / Stylists
create table public.employees (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete cascade not null,
  name text not null,
  basic_salary numeric(12,2) default 0,
  commission_type text default 'none' check (commission_type in ('per_head','percentage','both','none')),
  per_head_rate numeric(12,2) default 0,
  pct_rate numeric(5,4) default 0,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Transactions (sales + expenses)
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete cascade not null,
  date date not null,
  type text not null check (type in ('sale','expense')),
  amount numeric(12,2) not null,
  category text,
  notes text,
  services text[],
  customer_id uuid references public.customers(id) on delete set null,
  employee_id uuid references public.employees(id) on delete set null,
  source text default 'manual_entry' check (source in ('image_upload','manual_entry')),
  raw_image_url text,
  created_at timestamptz default now()
);

-- Planned / Recurring Expenses (for forecasting)
create table public.planned_expenses (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete cascade not null,
  name text not null,
  amount numeric(12,2) not null,
  frequency text default 'monthly' check (frequency in ('monthly','one_time')),
  due_date date,
  month integer,
  year integer,
  is_paid boolean default false,
  created_at timestamptz default now()
);

-- Revenue projections (manual monthly input)
create table public.revenue_projections (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete cascade not null,
  month integer not null check (month between 1 and 12),
  year integer not null,
  projected_amount numeric(12,2) default 0,
  updated_at timestamptz default now(),
  unique(branch_id, month, year)
);

-- Cash Advances (CA)
create table public.cash_advances (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete cascade not null,
  employee_id uuid references public.employees(id) on delete cascade not null,
  amount numeric(12,2) not null,
  date date not null,
  notes text,
  month integer not null,
  year integer not null,
  created_at timestamptz default now()
);

-- Payroll records (monthly snapshots, saved after each payroll run)
create table public.payroll_records (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete cascade not null,
  employee_id uuid references public.employees(id) on delete cascade not null,
  month integer not null,
  year integer not null,
  basic numeric(12,2) default 0,
  total_sales_base numeric(12,2) default 0,
  excluded_stylist_sales numeric(12,2) default 0,
  service_charge_deduction numeric(12,2) default 0,
  net_commission_base numeric(12,2) default 0,
  commission_earned numeric(12,2) default 0,
  service_charge_paid numeric(12,2) default 0,
  tips numeric(12,2) default 0,
  total_ca numeric(12,2) default 0,
  total_earned numeric(12,2) default 0,
  paid_amount numeric(12,2) default 0,
  balance_remaining numeric(12,2) default 0,
  notes text,
  updated_at timestamptz default now(),
  unique(branch_id, employee_id, month, year)
);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

alter table public.branches enable row level security;
alter table public.user_branches enable row level security;
alter table public.customers enable row level security;
alter table public.employees enable row level security;
alter table public.transactions enable row level security;
alter table public.planned_expenses enable row level security;
alter table public.revenue_projections enable row level security;
alter table public.cash_advances enable row level security;
alter table public.payroll_records enable row level security;

-- Helper function: get branch IDs for the current user
create or replace function public.my_branch_ids()
returns setof uuid language sql security definer stable as $$
  select branch_id from public.user_branches where user_id = auth.uid()
$$;

-- Helper function: check if current user is an owner
create or replace function public.is_owner()
returns boolean language sql security definer stable as $$
  select exists (select 1 from public.user_branches where user_id = auth.uid() and is_owner = true)
$$;

-- Branches: visible to members
create policy "Users see their branches" on public.branches
  for select using (id in (select public.my_branch_ids()));

-- user_branches: users see their own rows
create policy "Users see their own assignments" on public.user_branches
  for select using (user_id = auth.uid());

-- All data tables: users can CRUD rows in their branches
create policy "Branch data select" on public.customers
  for select using (branch_id in (select public.my_branch_ids()));
create policy "Branch data insert" on public.customers
  for insert with check (branch_id in (select public.my_branch_ids()));
create policy "Branch data update" on public.customers
  for update using (branch_id in (select public.my_branch_ids()));
create policy "Branch data delete" on public.customers
  for delete using (branch_id in (select public.my_branch_ids()));

create policy "Branch data select" on public.employees
  for select using (branch_id in (select public.my_branch_ids()));
create policy "Branch data insert" on public.employees
  for insert with check (branch_id in (select public.my_branch_ids()));
create policy "Branch data update" on public.employees
  for update using (branch_id in (select public.my_branch_ids()));
create policy "Branch data delete" on public.employees
  for delete using (branch_id in (select public.my_branch_ids()));

create policy "Branch data select" on public.transactions
  for select using (branch_id in (select public.my_branch_ids()));
create policy "Branch data insert" on public.transactions
  for insert with check (branch_id in (select public.my_branch_ids()));
create policy "Branch data update" on public.transactions
  for update using (branch_id in (select public.my_branch_ids()));
create policy "Branch data delete" on public.transactions
  for delete using (branch_id in (select public.my_branch_ids()));

create policy "Branch data select" on public.planned_expenses
  for select using (branch_id in (select public.my_branch_ids()));
create policy "Branch data insert" on public.planned_expenses
  for insert with check (branch_id in (select public.my_branch_ids()));
create policy "Branch data update" on public.planned_expenses
  for update using (branch_id in (select public.my_branch_ids()));
create policy "Branch data delete" on public.planned_expenses
  for delete using (branch_id in (select public.my_branch_ids()));

create policy "Branch data select" on public.revenue_projections
  for select using (branch_id in (select public.my_branch_ids()));
create policy "Branch data insert" on public.revenue_projections
  for insert with check (branch_id in (select public.my_branch_ids()));
create policy "Branch data update" on public.revenue_projections
  for update using (branch_id in (select public.my_branch_ids()));
create policy "Branch data delete" on public.revenue_projections
  for delete using (branch_id in (select public.my_branch_ids()));

create policy "Branch data select" on public.cash_advances
  for select using (branch_id in (select public.my_branch_ids()));
create policy "Branch data insert" on public.cash_advances
  for insert with check (branch_id in (select public.my_branch_ids()));
create policy "Branch data update" on public.cash_advances
  for update using (branch_id in (select public.my_branch_ids()));
create policy "Branch data delete" on public.cash_advances
  for delete using (branch_id in (select public.my_branch_ids()));

create policy "Branch data select" on public.payroll_records
  for select using (branch_id in (select public.my_branch_ids()));
create policy "Branch data insert" on public.payroll_records
  for insert with check (branch_id in (select public.my_branch_ids()));
create policy "Branch data update" on public.payroll_records
  for update using (branch_id in (select public.my_branch_ids()));
create policy "Branch data delete" on public.payroll_records
  for delete using (branch_id in (select public.my_branch_ids()));

-- ============================================================
-- SAMPLE DATA - Insert your 4 branches here
-- ============================================================
insert into public.branches (name, city) values
  ('Mabalacat', 'Mabalacat City'),
  ('Branch 2', 'City 2'),
  ('Branch 3', 'City 3'),
  ('Branch 4', 'City 4');
