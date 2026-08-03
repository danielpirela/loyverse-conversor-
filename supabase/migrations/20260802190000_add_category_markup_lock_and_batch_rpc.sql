begin;

alter table public.catalog_items
  add column category_markup_locked boolean not null default false;

update public.catalog_items
set markup_percent = null
where markup_percent < 0 or markup_percent >= 100;

alter table public.catalog_items
  add constraint catalog_items_markup_percent_range
  check (markup_percent is null or (markup_percent >= 0 and markup_percent < 100));

create or replace function public.apply_category_markup(
  p_category text,
  p_markup_percent numeric
)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = public, pg_temp
as $$
declare
  result jsonb;
begin
  if p_markup_percent is null or p_markup_percent < 0 or p_markup_percent >= 100 then
    raise exception using
      errcode = '22023',
      message = 'El margen debe ser mayor o igual a 0 y menor a 100.';
  end if;

  with category_items as materialized (
    select
      item.id,
      item.category_markup_locked,
      item.usd_cost
    from public.catalog_items as item
    where case
      when jsonb_typeof(item.loyverse_metadata -> 'category') = 'string'
        then item.loyverse_metadata ->> 'category'
      else 'Sin categoría'
    end = p_category
  ),
  updated as (
    update public.catalog_items as item
    set
      markup_percent = p_markup_percent,
      usd_price = round(item.usd_cost / (1 - (p_markup_percent / 100)), 2)
    from category_items as selected
    where item.id = selected.id
      and not selected.category_markup_locked
      and selected.usd_cost is not null
      and selected.usd_cost <> 'NaN'::numeric
    returning
      item.id,
      item.product_name,
      item.variant_name,
      case
        when jsonb_typeof(item.loyverse_metadata -> 'category') = 'string'
          then item.loyverse_metadata ->> 'category'
        else 'Sin categoría'
      end as category,
      item.usd_cost,
      item.usd_price,
      item.markup_percent,
      item.category_markup_locked,
      item.updated_at
  ),
  summary as (
    select
      (select count(*) from updated) as updated_count,
      count(*) filter (where category_markup_locked) as skipped_locked_count,
      count(*) filter (
        where not category_markup_locked
          and (usd_cost is null or usd_cost = 'NaN'::numeric)
      )
        as skipped_without_cost_count
    from category_items
  )
  select jsonb_build_object(
    'updated_items', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', item.id,
            'product_name', item.product_name,
            'variant_name', item.variant_name,
            'category', item.category,
            'usd_cost', item.usd_cost::text,
            'usd_price', item.usd_price::text,
            'markup_percent', item.markup_percent,
            'category_markup_locked', item.category_markup_locked,
            'updated_at', item.updated_at
          )
          order by item.product_name, item.variant_name, item.id
        )
        from updated as item
      ),
      '[]'::jsonb
    ),
    'updated_count', summary.updated_count,
    'skipped_count', summary.skipped_locked_count + summary.skipped_without_cost_count,
    'skipped_locked_count', summary.skipped_locked_count,
    'skipped_without_cost_count', summary.skipped_without_cost_count
  )
  into result
  from summary;

  return result;
end;
$$;

revoke all privileges
on function public.apply_category_markup(text, numeric)
from public, anon, authenticated, service_role;

grant execute
on function public.apply_category_markup(text, numeric)
to service_role;

commit;
