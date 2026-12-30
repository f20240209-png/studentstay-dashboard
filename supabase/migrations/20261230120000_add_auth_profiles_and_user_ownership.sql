-- Week 2: Supabase Auth Profiles, Automatic User Trigger & Workspace Ownership

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  display_name text not null default '',
  role text not null default 'student' check (role in ('student', 'partner', 'admin')),
  is_anonymous boolean not null default false,
  default_workspace_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);

alter table public.crm_leads
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create index if not exists crm_leads_user_id_idx on public.crm_leads (user_id);

create or replace function private.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid());
$$;

revoke all on function private.current_user_role() from public;
grant execute on function private.current_user_role() to authenticated, service_role;

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  derived_name text;
begin
  derived_name := coalesce(
    nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'name'), ''),
    ''
  );

  insert into public.profiles (
    id,
    email,
    display_name,
    role,
    is_anonymous,
    default_workspace_id
  )
  values (
    new.id,
    coalesce(new.email, ''),
    derived_name,
    'student',
    coalesce(new.is_anonymous, false),
    'u_' || pg_catalog.replace(new.id::text, '-', '')
  )
  on conflict (id) do update set
    email = coalesce(excluded.email, public.profiles.email),
    is_anonymous = excluded.is_anonymous,
    updated_at = now();

  return new;
end;
$$;

revoke all on function private.handle_new_auth_user() from public, anon, authenticated;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure private.handle_new_auth_user();

create or replace function private.sync_auth_user_to_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set
    email = coalesce(new.email, email),
    is_anonymous = coalesce(new.is_anonymous, false),
    updated_at = now()
  where id = new.id;
  return new;
end;
$$;

revoke all on function private.sync_auth_user_to_profile() from public, anon, authenticated;

create or replace trigger on_auth_user_updated
  after update of email, is_anonymous on auth.users
  for each row execute procedure private.sync_auth_user_to_profile();

alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, authenticated;
grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.profiles to service_role;

create policy "Users read own profile"
  on public.profiles for select
  to authenticated
  using ( (select auth.uid()) = id );

create policy "Users update own profile without changing role"
  on public.profiles for update
  to authenticated
  using ( (select auth.uid()) = id )
  with check (
    (select auth.uid()) = id
    and role = (select private.current_user_role())
  );

alter policy "Workspace or CRM server reads leads"
  on public.crm_leads
  using (
    (select private.is_crm_server())
    or ((select auth.uid()) is not null and user_id = (select auth.uid()))
    or workspace_id = (select private.request_workspace_id())
  );

alter policy "Workspace or CRM server inserts leads"
  on public.crm_leads
  with check (
    (select private.is_crm_server())
    or ((select auth.uid()) is not null and user_id = (select auth.uid()))
    or (user_id is null and workspace_id = (select private.request_workspace_id()))
  );

alter policy "Workspace or CRM server updates leads"
  on public.crm_leads
  using (
    (select private.is_crm_server())
    or ((select auth.uid()) is not null and user_id = (select auth.uid()))
    or (user_id is null and workspace_id = (select private.request_workspace_id()))
  )
  with check (
    (select private.is_crm_server())
    or ((select auth.uid()) is not null and user_id = (select auth.uid()))
    or (user_id is null and workspace_id = (select private.request_workspace_id()))
  );
