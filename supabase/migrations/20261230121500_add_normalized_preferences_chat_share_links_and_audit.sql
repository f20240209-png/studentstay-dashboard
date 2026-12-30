-- Week 3: Normalized Preferences, Agent Messages, Revocable Share Links, Audit Log & Child-Table auth.uid() RLS

alter table public.crm_enquiries
  add column if not exists user_id uuid references auth.users(id) on delete set null;
create index if not exists crm_enquiries_user_id_idx on public.crm_enquiries (user_id);

alter table public.crm_voice_calls
  add column if not exists user_id uuid references auth.users(id) on delete set null;
create index if not exists crm_voice_calls_user_id_idx on public.crm_voice_calls (user_id);

alter table public.crm_activities
  add column if not exists user_id uuid references auth.users(id) on delete set null;
create index if not exists crm_activities_user_id_idx on public.crm_activities (user_id);

create table if not exists public.student_preferences (
  workspace_id text primary key references public.crm_leads(workspace_id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  search_mode text not null default 'solo' check (search_mode in ('solo', 'group')),
  group_size integer not null default 1 check (group_size >= 1 and group_size <= 10),
  search_scope text not null default 'all-melbourne' check (search_scope in ('selected-suburbs', 'all-melbourne')),
  campus text not null default 'rmit-city',
  preferred_suburbs text[] not null default '{}',
  max_weekly_budget integer not null default 450 check (max_weekly_budget >= 50 and max_weekly_budget <= 10000),
  preferred_move_in text not null default '',
  latest_move_in text not null default '',
  min_lease_weeks integer not null default 26,
  max_lease_weeks integer not null default 52,
  room_type text not null default 'Any',
  private_bathroom text not null default 'Preferred',
  furnished boolean not null default false,
  bills_included text not null default 'Preferred',
  weight_budget integer not null default 35 check (weight_budget >= 0 and weight_budget <= 100),
  weight_location integer not null default 25 check (weight_location >= 0 and weight_location <= 100),
  weight_bills integer not null default 15 check (weight_bills >= 0 and weight_bills <= 100),
  weight_room_and_bath integer not null default 15 check (weight_room_and_bath >= 0 and weight_room_and_bath <= 100),
  weight_lease integer not null default 10 check (weight_lease >= 0 and weight_lease <= 100),
  updated_at timestamptz not null default now()
);

create index if not exists student_preferences_user_id_idx on public.student_preferences (user_id);

create table if not exists public.agent_messages (
  id text primary key,
  workspace_id text not null references public.crm_leads(workspace_id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  executed_actions text[] not null default '{}',
  referenced_property_ids text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists agent_messages_workspace_created_idx on public.agent_messages (workspace_id, created_at asc);
create index if not exists agent_messages_user_id_idx on public.agent_messages (user_id);

create table if not exists public.share_links (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  token_prefix text not null,
  workspace_id text not null references public.crm_leads(workspace_id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  label text not null default 'Parents & Roommates Shortlist',
  expires_at timestamptz not null,
  revoked_at timestamptz,
  view_count integer not null default 0 check (view_count >= 0),
  last_viewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists share_links_workspace_created_idx on public.share_links (workspace_id, created_at desc);
create index if not exists share_links_user_id_idx on public.share_links (user_id);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor_type text not null check (actor_type in ('admin', 'student', 'system')),
  actor_id text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_created_idx on public.audit_log (created_at desc);
create index if not exists audit_log_entity_idx on public.audit_log (entity_type, entity_id);

alter table public.student_preferences enable row level security;
alter table public.agent_messages enable row level security;
alter table public.share_links enable row level security;
alter table public.audit_log enable row level security;

revoke all on table public.student_preferences from anon, authenticated;
revoke all on table public.agent_messages from anon, authenticated;
revoke all on table public.share_links from anon, authenticated;
revoke all on table public.audit_log from anon, authenticated;

grant select, insert, update, delete on table public.student_preferences to anon, authenticated, service_role;
grant select, insert, update, delete on table public.agent_messages to anon, authenticated, service_role;
grant select, insert, update, delete on table public.share_links to anon, authenticated, service_role;
grant select, insert on table public.audit_log to anon, authenticated, service_role;
grant usage, select on sequence public.audit_log_id_seq to anon, authenticated, service_role;
