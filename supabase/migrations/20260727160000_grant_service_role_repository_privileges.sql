begin;

alter table public.catalog_items enable row level security;
alter table public.exchange_rates enable row level security;
alter table public.sync_runs enable row level security;
alter table public.sync_run_items enable row level security;

revoke all privileges
on table
  public.catalog_items,
  public.exchange_rates,
  public.sync_runs,
  public.sync_run_items
from public, anon, authenticated, service_role;

grant usage on schema public to service_role;

grant select, insert, update
on table
  public.catalog_items,
  public.exchange_rates,
  public.sync_runs,
  public.sync_run_items
to service_role;

commit;
