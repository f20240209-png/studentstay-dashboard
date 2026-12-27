-- Homivo AI Relational CRM & Workspace Schema (Melbourne Housing Agent + B2B Partner CRM)

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

create table if not exists private.crm_server_tokens (
  token_hash text primary key,
  label text not null,
  created_at timestamptz not null default now()
);

revoke all on table private.crm_server_tokens from public, anon, authenticated;
grant select, insert, update, delete on table private.crm_server_tokens to service_role;

create or replace function private.request_workspace_id()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(
    pg_catalog.btrim(
      coalesce(
        (pg_catalog.current_setting('request.headers', true)::json ->> 'x-workspace-id'),
        ''
      )
    ),
    ''
  );
$$;

create or replace function private.is_crm_server()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  raw_token text;
  hashed text;
begin
  raw_token := nullif(
    pg_catalog.btrim(
      coalesce(
        (pg_catalog.current_setting('request.headers', true)::json ->> 'x-homivo-server-token'),
        ''
      )
    ),
    ''
  );
  if raw_token is null then
    return false;
  end if;
  hashed := pg_catalog.encode(
    pg_catalog.sha256(pg_catalog.convert_to(raw_token, 'UTF8')),
    'hex'
  );
  return exists (
    select 1
    from private.crm_server_tokens t
    where t.token_hash = hashed
  );
end;
$$;

revoke all on function private.request_workspace_id() from public;
grant execute on function private.request_workspace_id() to anon, authenticated, service_role;

revoke all on function private.is_crm_server() from public;
grant execute on function private.is_crm_server() to anon, authenticated, service_role;

create table if not exists public.crm_partners (
  id text primary key,
  name text not null,
  portal_source text not null unique,
  partner_tier text not null check (
    partner_tier in ('FEATURED_DIRECT', 'PBSA_OPERATOR', 'AGGREGATOR_AFFILIATE', 'MARKETPLACE_PORTAL')
  ),
  commission_model text not null,
  estimated_cpa_aud integer not null default 0 check (estimated_cpa_aud >= 0),
  integration_mode text not null,
  contact_name text not null default '',
  contact_email text not null default '',
  contact_phone text not null default '',
  website_url text not null default '',
  notes text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists crm_partners_tier_active_idx on public.crm_partners (partner_tier, active);

create table if not exists public.crm_leads (
  workspace_id text primary key,
  student_name text not null default 'Guest Student',
  email text not null default '',
  personal_phone text not null default '',
  ai_agent_phone text not null,
  gender text not null default 'Prefer not to say',
  age integer,
  campus text not null default 'rmit-city',
  search_mode text not null default 'solo' check (search_mode in ('solo', 'group')),
  group_size integer not null default 1 check (group_size >= 1 and group_size <= 10),
  max_weekly_budget integer not null default 450,
  preferred_suburbs text[] not null default '{}',
  preferred_move_in text not null default '',
  room_type text not null default 'Any',
  lead_stage text not null default 'BROWSING' check (
    lead_stage in (
      'BROWSING',
      'ONBOARDED',
      'AI_ENQUIRING',
      'SHORTLIST_READY',
      'INSPECTION_BOOKED',
      'LEASE_SIGNED',
      'ARCHIVED'
    )
  ),
  lead_source text not null default 'Live Web App',
  assigned_advisor text not null default 'Homivo Voice AI',
  crm_notes text not null default '',
  onboarded boolean not null default false,
  enquiries_count integer not null default 0,
  shortlisted_count integer not null default 0,
  cancelled_count integer not null default 0,
  workspace_state jsonb not null default '{}'::jsonb,
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists crm_leads_stage_updated_idx on public.crm_leads (lead_stage, updated_at desc);
create index if not exists crm_leads_campus_idx on public.crm_leads (campus);
create index if not exists crm_leads_onboarded_updated_idx on public.crm_leads (onboarded, updated_at desc);

create table if not exists public.crm_enquiries (
  id text primary key,
  workspace_id text not null references public.crm_leads(workspace_id) on delete cascade,
  partner_id text references public.crm_partners(id) on delete set null,
  property_id text not null,
  property_title text not null,
  suburb text not null,
  source_portal text not null,
  agency_name text not null default '',
  agency_phone text not null default '',
  listing_url text not null default '',
  pipeline_stage text not null check (
    pipeline_stage in (
      'ENQUIRED',
      'CALL_IN_PROGRESS',
      'REPORT_READY',
      'SHORTLISTED',
      'INSPECTION_BOOKED',
      'LEASE_SIGNED',
      'CANCELLED_BY_AI'
    )
  ),
  quoted_weekly_rent integer not null default 0,
  verified_weekly_rent integer,
  verified_total_weekly_cost integer,
  bills_included text not null default 'UNKNOWN',
  recommendation text,
  executive_summary text not null default '',
  price_conflict_note text,
  scam_or_pressure_flag boolean not null default false,
  cancellation_note text,
  estimated_partner_revenue_aud integer not null default 0,
  crm_deal_notes text not null default '',
  enquired_at timestamptz,
  shortlisted_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, property_id)
);

create index if not exists crm_enquiries_workspace_id_idx on public.crm_enquiries (workspace_id);
create index if not exists crm_enquiries_partner_id_idx on public.crm_enquiries (partner_id);
create index if not exists crm_enquiries_stage_updated_idx on public.crm_enquiries (pipeline_stage, updated_at desc);
create index if not exists crm_enquiries_suburb_idx on public.crm_enquiries (suburb);

create table if not exists public.crm_voice_calls (
  id text primary key,
  workspace_id text not null references public.crm_leads(workspace_id) on delete cascade,
  enquiry_id text references public.crm_enquiries(id) on delete cascade,
  property_id text not null,
  property_title text not null,
  agency_name text not null default '',
  agent_contact_name text not null default '',
  ai_phone text not null,
  counterparty_phone text not null default '',
  call_direction text not null check (
    call_direction in ('INBOUND_CALLBACK', 'OUTBOUND_ENQUIRY', 'OUTBOUND_CANCELLATION')
  ),
  call_status text not null default 'COMPLETED' check (
    call_status in ('QUEUED', 'IN_PROGRESS', 'COMPLETED', 'FAILED')
  ),
  duration_sec integer not null default 0,
  headline text not null default '',
  outcome_recommendation text,
  scam_or_pressure_flag boolean not null default false,
  verified_facts jsonb not null default '[]'::jsonb,
  transcript_turns jsonb not null default '[]'::jsonb,
  recording_url text,
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists crm_voice_calls_workspace_id_idx on public.crm_voice_calls (workspace_id);
create index if not exists crm_voice_calls_enquiry_id_idx on public.crm_voice_calls (enquiry_id);
create index if not exists crm_voice_calls_completed_idx on public.crm_voice_calls (completed_at desc);

create table if not exists public.crm_activities (
  id text primary key,
  workspace_id text not null references public.crm_leads(workspace_id) on delete cascade,
  event_type text not null,
  title text not null,
  details text not null default '',
  property_id text,
  occurred_at timestamptz not null default now()
);

create index if not exists crm_activities_workspace_id_idx on public.crm_activities (workspace_id);
create index if not exists crm_activities_occurred_idx on public.crm_activities (occurred_at desc);

alter table public.crm_partners enable row level security;
alter table public.crm_leads enable row level security;
alter table public.crm_enquiries enable row level security;
alter table public.crm_voice_calls enable row level security;
alter table public.crm_activities enable row level security;
