-- Week 6: Portable Postgres Enquiry Job Queue, Shared Cross-Instance Quotas & Runtime Kill Switches

create table if not exists public.enquiry_jobs (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  workspace_id text not null references public.crm_leads(workspace_id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  property_id text not null,
  agency_phone text not null default '',
  job_type text not null check (job_type in ('OUTBOUND_ENQUIRY', 'OUTBOUND_CANCELLATION', 'INBOUND_CALLBACK')),
  provider text not null default 'simulated' check (provider in ('simulated', 'vapi')),
  status text not null default 'QUEUED' check (
    status in ('QUEUED', 'RUNNING', 'RETRY_SCHEDULED', 'COMPLETED', 'FAILED', 'CANCELLED')
  ),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts >= 1 and max_attempts <= 10),
  run_after timestamptz not null default now(),
  locked_at timestamptz,
  completed_at timestamptz,
  last_error text,
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists enquiry_jobs_queue_poll_idx on public.enquiry_jobs (status, run_after asc);
create index if not exists enquiry_jobs_workspace_created_idx on public.enquiry_jobs (workspace_id, created_at desc);
create index if not exists enquiry_jobs_agency_status_idx on public.enquiry_jobs (agency_phone, status);
create index if not exists enquiry_jobs_user_id_idx on public.enquiry_jobs (user_id);

create table if not exists public.usage_counters (
  scope_key text not null,
  bucket_date date not null default (now() at time zone 'Australia/Melbourne')::date,
  metric text not null check (
    metric in ('agent_messages', 'tts_requests', 'voice_enquiries', 'voice_cancellations')
  ),
  count integer not null default 0 check (count >= 0),
  updated_at timestamptz not null default now(),
  primary key (scope_key, bucket_date, metric)
);

create index if not exists usage_counters_bucket_metric_idx on public.usage_counters (bucket_date, metric);

create table if not exists public.runtime_controls (
  key text primary key,
  enabled boolean not null default true,
  description text not null default '',
  updated_by text not null default 'system',
  updated_at timestamptz not null default now()
);

insert into public.runtime_controls (key, enabled, description, updated_by)
values
  ('ai_agent_enabled', true, 'Master AI conversational reasoning & Gemini chat endpoints', 'week6-seed'),
  ('voice_calls_enabled', true, 'Student voice enquiry and polite cancellation dispatching', 'week6-seed'),
  ('live_vapi_enabled', false, 'Live PSTN telephony via Vapi/Twilio (keep OFF until Week 8 go-live to preserve credits)', 'week6-seed')
on conflict (key) do nothing;

alter table public.enquiry_jobs enable row level security;
alter table public.usage_counters enable row level security;
alter table public.runtime_controls enable row level security;

grant select, insert, update, delete on table public.enquiry_jobs to anon, authenticated;
grant select, insert, update on table public.usage_counters to anon, authenticated;
grant select, insert, update on table public.runtime_controls to anon, authenticated;

create policy "Owner or CRM server reads enquiry jobs"
  on public.enquiry_jobs for select to anon, authenticated
  using (
    (select private.is_crm_server())
    or ((select auth.uid()) is not null and user_id = (select auth.uid()))
    or (user_id is null and workspace_id = (select private.request_workspace_id()))
  );

create policy "CRM server inserts enquiry jobs"
  on public.enquiry_jobs for insert to anon, authenticated
  with check ((select private.is_crm_server()));

create policy "CRM server updates enquiry jobs"
  on public.enquiry_jobs for update to anon, authenticated
  using ((select private.is_crm_server()))
  with check ((select private.is_crm_server()));

create policy "CRM server deletes enquiry jobs"
  on public.enquiry_jobs for delete to anon, authenticated
  using ((select private.is_crm_server()));

create policy "CRM server reads usage counters"
  on public.usage_counters for select to anon, authenticated
  using ((select private.is_crm_server()));

create policy "CRM server inserts usage counters"
  on public.usage_counters for insert to anon, authenticated
  with check ((select private.is_crm_server()));

create policy "CRM server updates usage counters"
  on public.usage_counters for update to anon, authenticated
  using ((select private.is_crm_server()))
  with check ((select private.is_crm_server()));

create policy "CRM server reads runtime controls"
  on public.runtime_controls for select to anon, authenticated
  using ((select private.is_crm_server()));

create policy "CRM server inserts runtime controls"
  on public.runtime_controls for insert to anon, authenticated
  with check ((select private.is_crm_server()));

create policy "CRM server updates runtime controls"
  on public.runtime_controls for update to anon, authenticated
  using ((select private.is_crm_server()))
  with check ((select private.is_crm_server()));

create or replace function public.consume_daily_quota(
  p_scope_key text,
  p_metric text,
  p_limit integer,
  p_increment integer default 1
)
returns table(allowed boolean, current_count integer, remaining integer)
language plpgsql
security invoker
set search_path to ''
as $$
declare
  v_today date := (pg_catalog.now() at time zone 'Australia/Melbourne')::date;
  v_current integer;
begin
  if not (select private.is_crm_server()) and current_user <> 'service_role' then
    raise exception 'permission denied for quota check' using errcode = '42501';
  end if;

  insert into public.usage_counters (scope_key, bucket_date, metric, count, updated_at)
  values (p_scope_key, v_today, p_metric, 0, pg_catalog.now())
  on conflict (scope_key, bucket_date, metric) do nothing;

  select u.count into v_current
  from public.usage_counters u
  where u.scope_key = p_scope_key
    and u.bucket_date = v_today
    and u.metric = p_metric
  for update;

  if v_current + p_increment > p_limit then
    return query select false, v_current, greatest(0, p_limit - v_current);
    return;
  end if;

  update public.usage_counters u
  set count = v_current + p_increment,
      updated_at = pg_catalog.now()
  where u.scope_key = p_scope_key
    and u.bucket_date = v_today
    and u.metric = p_metric;

  return query select true, v_current + p_increment, greatest(0, p_limit - (v_current + p_increment));
end;
$$;

grant execute on function public.consume_daily_quota(text, text, integer, integer) to anon, authenticated;
