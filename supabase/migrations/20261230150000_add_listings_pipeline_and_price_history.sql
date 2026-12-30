-- Week 5: Real PostgreSQL Listings Table, Deduplication, Price History & Sync Run Observability

create table if not exists public.listings (
  id text primary key,
  external_id text not null,
  source_portal text not null,
  partner_id text references public.crm_partners(id) on delete set null,
  title text not null,
  suburb text not null,
  postcode text not null default '3000',
  address text not null,
  listing_url text not null,
  image_url text,
  gallery_urls text[] not null default '{}',
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'STALE', 'LEASED', 'ARCHIVED')),
  is_live_listing boolean not null default false,
  is_featured_partner boolean not null default false,
  sponsor_badge text,
  agency_name text not null default '',
  agent_contact_name text not null default '',
  agency_phone text not null default '',
  reference_code text not null default '',
  weekly_rent integer not null check (weekly_rent > 0),
  bond integer not null default 0 check (bond >= 0),
  available_from text not null default '',
  min_lease_weeks integer not null default 26,
  max_lease_weeks integer not null default 52,
  room_type text not null default 'Private bedroom',
  bedrooms integer not null default 1,
  bathrooms integer not null default 1,
  max_occupants integer not null default 1,
  is_entire_property boolean not null default false,
  private_bathroom text not null default 'UNKNOWN',
  furnished text not null default 'UNKNOWN',
  bills_included text not null default 'UNKNOWN',
  estimated_bills_weekly integer not null default 25,
  amenities text[] not null default '{}',
  transit_summary text not null default '',
  catalog_payload jsonb not null default '{}'::jsonb,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  last_verified_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_portal, external_id)
);

create index if not exists listings_status_last_seen_idx on public.listings (status, last_seen_at desc);
create index if not exists listings_suburb_status_rent_idx on public.listings (suburb, status, weekly_rent);
create index if not exists listings_partner_id_idx on public.listings (partner_id);

create table if not exists public.listing_price_history (
  id bigint generated always as identity primary key,
  listing_id text not null references public.listings(id) on delete cascade,
  previous_weekly_rent integer,
  new_weekly_rent integer not null check (new_weekly_rent > 0),
  observed_at timestamptz not null default now()
);

create index if not exists listing_price_history_listing_observed_idx
  on public.listing_price_history (listing_id, observed_at desc);

create table if not exists public.listing_sync_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  trigger_type text not null check (trigger_type in ('seed', 'admin_manual', 'scheduled_cron')),
  status text not null check (status in ('SUCCESS', 'PARTIAL', 'FAILED')),
  upserted_count integer not null default 0,
  price_changes_count integer not null default 0,
  marked_stale_count integer not null default 0,
  notes text not null default '',
  started_at timestamptz not null default now(),
  completed_at timestamptz not null default now()
);

create index if not exists listing_sync_runs_started_idx on public.listing_sync_runs (started_at desc);

alter table public.listings enable row level security;
alter table public.listing_price_history enable row level security;
alter table public.listing_sync_runs enable row level security;

revoke all on table public.listings from anon, authenticated;
revoke all on table public.listing_price_history from anon, authenticated;
revoke all on table public.listing_sync_runs from anon, authenticated;

grant select, insert, update, delete on table public.listings to anon, authenticated, service_role;
grant select, insert on table public.listing_price_history to anon, authenticated, service_role;
grant usage, select on sequence public.listing_price_history_id_seq to anon, authenticated, service_role;
grant select, insert, update on table public.listing_sync_runs to anon, authenticated, service_role;
