-- StudentStay B2B2C Investor Prototype — Optional Supabase Free-Tier Schema
-- Paste into Supabase SQL Editor if connecting cloud persistence (zero-config local store works automatically without this).

create table if not exists public.studentstay_workspaces (
  id text primary key,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_studentstay_workspaces_updated_at
  on public.studentstay_workspaces (updated_at desc);
