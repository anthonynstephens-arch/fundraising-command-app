-- A store can change its markup without changing Shopify catalog prices.
-- Units are cents (fixed) or hundredths of a percent (percent).
create table public.customer_designer_pricing (
  campaign_id uuid primary key references public.campaigns(id) on delete cascade,
  campaign_product_id uuid not null unique references public.campaign_products(id),
  kind text not null check (kind in ('off','fixed','percent')),
  units integer not null check ((kind = 'off' and units = 0) or (kind <> 'off' and units between 1 and 1000000)),
  revision integer not null default 1 check (revision > 0),
  updated_by text not null,
  updated_at timestamptz not null default now()
);
alter table public.customer_designer_pricing enable row level security;
revoke all on public.customer_designer_pricing from public, anon, authenticated;
grant select, insert, update on public.customer_designer_pricing to service_role;

-- Store immutable checkout amounts separately from customer-visible, editable proofs.
alter table public.customer_design_reviews add column designer_pricing jsonb;
comment on column public.customer_design_reviews.designer_pricing is
  'Server quote at draft creation. All amounts in cents per unit. Null for legacy orders and unmarked designs.';

create function public.save_customer_designer_pricing(
  target_campaign uuid, expected_revision integer, markup_kind text, markup_units integer, actor_id text
) returns integer language plpgsql security invoker set search_path = '' as $$
declare
  attribution uuid;
  saved_revision integer;
begin
  if expected_revision = 0 then
    perform 1 from public.campaigns where id = target_campaign for update;
    if not found or exists (select 1 from public.customer_designer_pricing where campaign_id = target_campaign) then
      return null;
    end if;
    if markup_kind = 'off' and markup_units = 0 then return 0; end if;
    -- Existing payouts, refunds and balance reports join through campaign_products.
    -- Keep this reporting row inactive and unlinked to any Shopify merchandise.
    insert into public.campaign_products (campaign_id, title, is_active, contribution_type, contribution_value)
    values (target_campaign, 'Customer-designed apparel', false, 'fixed', 0)
    returning id into attribution;
    insert into public.customer_designer_pricing (campaign_id, campaign_product_id, kind, units, updated_by)
    values (target_campaign, attribution, markup_kind, markup_units, actor_id)
    returning revision into saved_revision;
  else
    update public.customer_designer_pricing
    set kind = markup_kind, units = markup_units, updated_by = actor_id, updated_at = now(), revision = revision + 1
    where campaign_id = target_campaign and revision = expected_revision
    returning revision into saved_revision;
  end if;
  return saved_revision;
end
$$;
revoke all on function public.save_customer_designer_pricing(uuid,integer,text,integer,text) from public, anon, authenticated;
grant execute on function public.save_customer_designer_pricing(uuid,integer,text,integer,text) to service_role;
notify pgrst, 'reload schema';
