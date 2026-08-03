create extension if not exists pgcrypto;

create type public.sync_run_status as enum (
  'running',
  'completed',
  'completed_with_errors',
  'failed'
);

create type public.sync_item_outcome as enum (
  'pending',
  'processing',
  'succeeded',
  'failed',
  'skipped'
);

create table public.catalog_items (
  id uuid primary key default gen_random_uuid(),
  loyverse_item_id text not null check (char_length(loyverse_item_id) > 0),
  loyverse_variant_id text not null check (char_length(loyverse_variant_id) > 0),
  product_name text not null check (char_length(trim(product_name)) > 0),
  variant_name text,
  usd_cost numeric(14, 2) check (usd_cost >= 0),
  usd_price numeric(14, 2) check (usd_price >= 0),
  loyverse_metadata jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (loyverse_item_id, loyverse_variant_id)
);

create table public.exchange_rates (
  id uuid primary key default gen_random_uuid(),
  rate_date date not null unique,
  usd_to_ves numeric(18, 6) not null check (usd_to_ves > 0),
  source text not null default 'BCV' check (char_length(trim(source)) > 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  idempotency_key uuid not null unique,
  status public.sync_run_status not null default 'running',
  rate_date date not null,
  rate_snapshot numeric(18, 6) not null check (rate_snapshot > 0),
  total_items integer not null default 0 check (total_items >= 0),
  ready_items integer not null default 0 check (ready_items >= 0),
  succeeded_items integer not null default 0 check (succeeded_items >= 0),
  failed_items integer not null default 0 check (failed_items >= 0),
  skipped_items integer not null default 0 check (skipped_items >= 0),
  request_context jsonb not null default '{}'::jsonb,
  error_summary text,
  last_request_at timestamptz,
  step_lock_id uuid,
  step_locked_at timestamptz,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index sync_runs_one_active_run_idx
  on public.sync_runs ((status))
  where status = 'running';

create table public.sync_run_items (
  id uuid primary key default gen_random_uuid(),
  sync_run_id uuid not null references public.sync_runs(id) on delete cascade,
  catalog_item_id uuid not null references public.catalog_items(id) on delete restrict,
  loyverse_item_id text not null,
  loyverse_variant_id text not null,
  product_name text not null,
  variant_name text,
  usd_cost numeric(14, 2),
  usd_price numeric(14, 2),
  ves_cost numeric(18, 2),
  ves_price numeric(18, 2),
  outcome public.sync_item_outcome not null default 'pending',
  request_fingerprint text,
  request_context jsonb not null default '{}'::jsonb,
  error_code text,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sync_run_id, catalog_item_id)
);

create index catalog_items_product_name_idx on public.catalog_items (product_name);
create index sync_run_items_pending_idx
  on public.sync_run_items (sync_run_id, outcome, loyverse_item_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger catalog_items_set_updated_at
before update on public.catalog_items
for each row execute function public.set_updated_at();

create trigger exchange_rates_set_updated_at
before update on public.exchange_rates
for each row execute function public.set_updated_at();

create trigger sync_runs_set_updated_at
before update on public.sync_runs
for each row execute function public.set_updated_at();

create trigger sync_run_items_set_updated_at
before update on public.sync_run_items
for each row execute function public.set_updated_at();

alter table public.catalog_items enable row level security;
alter table public.exchange_rates enable row level security;
alter table public.sync_runs enable row level security;
alter table public.sync_run_items enable row level security;

revoke all on public.catalog_items from anon, authenticated;
revoke all on public.exchange_rates from anon, authenticated;
revoke all on public.sync_runs from anon, authenticated;
revoke all on public.sync_run_items from anon, authenticated;
