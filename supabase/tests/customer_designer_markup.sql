begin;
set local role service_role;
do $$
declare
  org uuid;
  store_id uuid;
  product_id uuid;
  order_key uuid;
  v numeric;
begin
  select id into org from public.organizations where reporting_start_date is null or reporting_start_date<current_date-3 order by id limit 1;
  if org is null then raise exception 'Requires an organization with an open reporting period'; end if;
  insert into public.campaigns(organization_id,name,slug,starts_at,ends_at)
    values(org,'Pricing test','test-'||gen_random_uuid(),now()-interval '50 days',now()-interval '40 days') returning id into store_id;
  if public.save_customer_designer_pricing(store_id,0,'percent',2000,'test') is distinct from 1 then raise exception 'initial setting';end if;
  if public.save_customer_designer_pricing(store_id,0,'off',0,'test') is not null then raise exception 'stale write';end if;
  select pr.campaign_product_id into product_id from public.customer_designer_pricing pr join public.campaign_products cp on cp.id=pr.campaign_product_id and cp.campaign_id=pr.campaign_id where pr.campaign_id=store_id and not cp.is_active and cp.shopify_product_id is null and cp.shopify_variant_id is null;
  if product_id is null then raise exception 'missing attribution';end if;
  if public.save_customer_designer_pricing(store_id,1,'fixed',500,'test') is distinct from 2 then raise exception 'flat setting';end if;
  if public.save_customer_designer_pricing(store_id,2,'off',0,'test') is distinct from 3 then raise exception 'disable';end if;
  insert into public.orders(organization_id,campaign_id,shopify_order_id,shopify_order_number,status,placed_at) values(org,store_id,'test-'||gen_random_uuid(),'Test','paid',now()-interval '3 days') returning id into order_key;
  insert into public.order_items(order_id,campaign_product_id,title,quantity,unit_price,contribution_amount)
    values(order_key,product_id,'Example garment',2,36,9);
  select available into v from public.station_collection_balance(store_id);
  if v is distinct from 9 then raise exception 'incorrect earnings %',v;end if;
  update public.order_items set refunded_contribution_amount=4.50 where order_id=order_key;
  select available into v from public.station_collection_balance(store_id);
  if v is distinct from 4.50 then raise exception 'incorrect balance after refund %',v;end if;
  select payout_amount into v from public.generate_campaign_payout(store_id);
  if v is distinct from 4.50 then raise exception 'incorrect payout %',v;end if;
  if exists(select 1 from public.generate_campaign_payout(store_id)) then raise exception 'duplicate payout';end if;
end $$;
select 'PASS' as pricing_and_payout_checks;
rollback;
