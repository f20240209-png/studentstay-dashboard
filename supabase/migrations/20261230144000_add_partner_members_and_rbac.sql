-- Week 4: B2B Partner Member Scoping (RBAC) & Admin Audit Access

create table if not exists public.partner_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  partner_id text not null references public.crm_partners(id) on delete cascade,
  member_role text not null default 'viewer' check (member_role in ('owner', 'manager', 'viewer')),
  created_at timestamptz not null default now(),
  unique (user_id, partner_id)
);

create index if not exists partner_members_user_id_idx on public.partner_members (user_id);
create index if not exists partner_members_partner_id_idx on public.partner_members (partner_id);

alter table public.partner_members enable row level security;
revoke all on table public.partner_members from anon, authenticated;
grant select, insert, update, delete on table public.partner_members to anon, authenticated, service_role;

create policy "Users or CRM server read partner memberships"
  on public.partner_members for select
  to anon, authenticated
  using (
    (select private.is_crm_server())
    or ((select auth.uid()) is not null and user_id = (select auth.uid()))
  );

create policy "CRM server inserts partner memberships"
  on public.partner_members for insert
  to anon, authenticated
  with check ( (select private.is_crm_server()) );

create policy "CRM server updates partner memberships"
  on public.partner_members for update
  to anon, authenticated
  using ( (select private.is_crm_server()) )
  with check ( (select private.is_crm_server()) );

create policy "CRM server deletes partner memberships"
  on public.partner_members for delete
  to anon, authenticated
  using ( (select private.is_crm_server()) );

grant select, update on table public.profiles to anon;

create policy "CRM server reads profiles"
  on public.profiles for select
  to anon
  using ( (select private.is_crm_server()) );

create policy "CRM server updates profiles"
  on public.profiles for update
  to anon
  using ( (select private.is_crm_server()) )
  with check ( (select private.is_crm_server()) );
