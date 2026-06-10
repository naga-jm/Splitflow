-- ==========================================
-- SPLITFLOW DATABASE SCHEMA & SECURITY POLICIES
-- ==========================================

-- 1. Profiles Table (linked to auth.users)
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text not null,
  name text not null,
  public_id text unique not null,
  avatar_url text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Groups Table
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. Group Members Table
create table if not exists public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  role text default 'member' not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique(group_id, user_id)
);

-- 4. Expenses Table
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade not null,
  title text not null,
  amount numeric(12, 2) not null check (amount > 0),
  paid_by uuid references public.profiles(id) on delete cascade not null,
  receipt_url text,
  notes text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 5. Expense Splits Table
create table if not exists public.expense_splits (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid references public.expenses(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  amount numeric(12, 2) not null check (amount >= 0),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique(expense_id, user_id)
);

-- 6. Settlements Table
create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade not null,
  payer_id uuid references public.profiles(id) on delete cascade not null,
  receiver_id uuid references public.profiles(id) on delete cascade not null,
  amount numeric(12, 2) not null check (amount > 0),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- ==========================================
-- TRIGGERS & FUNCTIONS
-- ==========================================

-- Function to generate a unique random 6-character public ID (A-Z, 0-9)
create or replace function public.generate_public_id()
returns text as $$
declare
  chars text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  result text := '';
  i integer;
  done boolean := false;
begin
  while not done loop
    result := '';
    for i in 1..6 loop
      result := result || substr(chars, floor(random() * length(chars) + 1)::integer, 1);
    end loop;
    
    -- Check uniqueness
    if not exists (select 1 from public.profiles where public_id = result) then
      done := true;
    end if;
  end loop;
  return result;
end;
$$ language plpgsql volatile
set search_path = public;

-- Trigger to automatically create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, name, public_id, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', 'New Member'),
    public.generate_public_id(),
    coalesce(new.raw_user_meta_data->>'avatar_url', null)
  );
  return new;
end;
$$ language plpgsql security definer
set search_path = public;

-- Bind trigger to auth.users
create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Auto Confirm Emails function (bypasses GoTrue verification)
create or replace function public.auto_confirm_user_email()
returns trigger as $$
begin
  new.email_confirmed_at := now();
  new.confirmed_at := now();
  return new;
end;
$$ language plpgsql security definer
set search_path = public;

-- Bind auto-confirm trigger to auth.users (runs BEFORE insert)
create or replace trigger tr_auto_confirm_user_email
  before insert on auth.users
  for each row execute procedure public.auto_confirm_user_email();

-- Security definer helper to check group membership (solves RLS infinite recursion)
create or replace function public.is_group_member(group_uuid uuid, user_uuid uuid)
returns boolean as $$
begin
  return exists (
    select 1 from public.group_members
    where group_members.group_id = group_uuid
    and group_members.user_id = user_uuid
  );
end;
$$ language plpgsql security definer
set search_path = public;

-- ==========================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==========================================

-- Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;
alter table public.settlements enable row level security;

-- Profiles Policies
create policy "Allow authenticated users to read all profiles"
  on public.profiles for select
  to authenticated
  using (true);

create policy "Allow users to update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id);

-- Groups Policies
create policy "Allow group members to view their groups"
  on public.groups for select
  to authenticated
  using (public.is_group_member(id, auth.uid()) or created_by = auth.uid());

create policy "Allow authenticated users to create groups"
  on public.groups for insert
  to authenticated
  with check (true);

create policy "Allow group members to update their groups"
  on public.groups for update
  to authenticated
  using (public.is_group_member(id, auth.uid()) or created_by = auth.uid());

create policy "Allow group creator to delete their groups"
  on public.groups for delete
  to authenticated
  using (created_by = auth.uid());

-- Group Members Policies
create policy "Allow group members to view group members"
  on public.group_members for select
  to authenticated
  using (public.is_group_member(group_id, auth.uid()));

create policy "Allow group creators and existing group members to add new members"
  on public.group_members for insert
  to authenticated
  with check (
    exists (
      select 1 from public.groups
      where groups.id = group_id
      and groups.created_by = auth.uid()
    ) or
    public.is_group_member(group_id, auth.uid())
  );

create policy "Allow members to remove themselves or group creator to remove anyone"
  on public.group_members for delete
  to authenticated
  using (
    user_id = auth.uid() or
    exists (
      select 1 from public.groups
      where groups.id = group_id
      and groups.created_by = auth.uid()
    )
  );

-- Expenses Policies
create policy "Allow group members to view expenses in their groups"
  on public.expenses for select
  to authenticated
  using (public.is_group_member(group_id, auth.uid()));

create policy "Allow group members to create expenses in their groups"
  on public.expenses for insert
  to authenticated
  with check (public.is_group_member(group_id, auth.uid()));

create policy "Allow expense creator or group owner to update expenses"
  on public.expenses for update
  to authenticated
  using (
    paid_by = auth.uid() or
    exists (
      select 1 from public.groups
      where groups.id = group_id
      and groups.created_by = auth.uid()
    )
  );

create policy "Allow expense creator or group owner to delete expenses"
  on public.expenses for delete
  to authenticated
  using (
    paid_by = auth.uid() or
    exists (
      select 1 from public.groups
      where groups.id = group_id
      and groups.created_by = auth.uid()
    )
  );

-- Expense Splits Policies
create policy "Allow group members to view splits for expenses in their groups"
  on public.expense_splits for select
  to authenticated
  using (
    exists (
      select 1 from public.expenses
      where expenses.id = expense_id
      and public.is_group_member(expenses.group_id, auth.uid())
    )
  );

create policy "Allow group members to insert splits for expenses in their groups"
  on public.expense_splits for insert
  to authenticated
  with check (
    exists (
      select 1 from public.expenses
      where expenses.id = expense_id
      and public.is_group_member(expenses.group_id, auth.uid())
    )
  );

create policy "Allow group members to update splits for expenses in their groups"
  on public.expense_splits for update
  to authenticated
  using (
    exists (
      select 1 from public.expenses
      where expenses.id = expense_id
      and public.is_group_member(expenses.group_id, auth.uid())
    )
  );

create policy "Allow group members to delete splits for expenses in their groups"
  on public.expense_splits for delete
  to authenticated
  using (
    exists (
      select 1 from public.expenses
      where expenses.id = expense_id
      and public.is_group_member(expenses.group_id, auth.uid())
    )
  );

-- Settlements Policies
create policy "Allow group members to view settlements in their groups"
  on public.settlements for select
  to authenticated
  using (public.is_group_member(group_id, auth.uid()));

create policy "Allow group members to create settlements in their groups"
  on public.settlements for insert
  to authenticated
  with check (public.is_group_member(group_id, auth.uid()));

create policy "Allow participants of settlement to delete it"
  on public.settlements for delete
  to authenticated
  using (payer_id = auth.uid() or receiver_id = auth.uid());

-- ==========================================
-- STORAGE POLICIES
-- ==========================================

-- Insert bucket info if not exists
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', true)
on conflict (id) do nothing;

-- Enable RLS on storage objects (default in Supabase, postgres user is not owner)

-- Storage select policy (only group members can view files under the group's directory path)
create policy "Allow group members to read receipts"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and exists (
      select 1 from public.group_members
      where group_members.group_id = split_part(name, '/', 1)::uuid
      and group_members.user_id = auth.uid()
    )
  );

-- Storage insert policy (only group members can upload files under the group's directory path)
create policy "Allow group members to upload receipts"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'receipts'
    and exists (
      select 1 from public.group_members
      where group_members.group_id = split_part(name, '/', 1)::uuid
      and group_members.user_id = auth.uid()
    )
  );

-- Storage delete policy (only group members can delete files under the group's directory path)
create policy "Allow group members to delete receipts"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'receipts'
    and exists (
      select 1 from public.group_members
      where group_members.group_id = split_part(name, '/', 1)::uuid
      and group_members.user_id = auth.uid()
    )
  );

-- ==========================================
-- PRIVILEGES & SECURITY GRANTS
-- ==========================================

-- Grant execute permissions on functions to all auth admin roles
grant execute on function public.handle_new_user() to supabase_auth_admin;
grant execute on function public.generate_public_id() to supabase_auth_admin;
grant execute on function public.auto_confirm_user_email() to supabase_auth_admin;
grant execute on function public.is_group_member(uuid, uuid) to supabase_auth_admin;

grant execute on function public.handle_new_user() to public;
grant execute on function public.generate_public_id() to public;
grant execute on function public.auto_confirm_user_email() to public;
grant execute on function public.is_group_member(uuid, uuid) to public;

grant usage on schema public to supabase_auth_admin;
