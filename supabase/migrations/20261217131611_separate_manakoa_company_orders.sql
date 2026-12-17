-- Company purchases retain the original Shopify and campaign order records.
-- Only Play Manakoa's verified company purchaser is excluded from campaign metrics.
alter table public.orders add column if not exists is_company_order boolean not null default false;
create table if not exists public.manakoa_company_orders (
  shopify_order_id text primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_number text not null,
  placed_at timestamptz not null,
  shopify_updated_at timestamptz not null,
  event_received_at timestamptz not null,
  currency text not null,
  original_total numeric not null,
  current_total numeric not null,
  financial_status text not null,
  fulfillment_status text not null,
  line_items jsonb not null default '[]'::jsonb
);
alter table public.manakoa_company_orders enable row level security;
revoke all on public.manakoa_company_orders from public, anon, authenticated;
grant select, insert, update, delete on public.manakoa_company_orders to service_role;
create index if not exists manakoa_company_orders_org_date_idx on public.manakoa_company_orders(organization_id, placed_at desc);

-- Store a deliberately limited order summary from the verified Shopify event log.
-- Recognize the actual Shopify customer ID and company email, not a similar name
-- on an unrelated store order. An already verified order stays in this ledger.
create or replace function public.record_manakoa_company_order(p jsonb, received_at timestamptz)
returns void language plpgsql set search_path=public as $$
declare oid text; org uuid; placed timestamptz; updated timestamptz; lines jsonb;
begin
  oid := regexp_replace(coalesce(p->>'id',''),'^gid://shopify/Order/','');
  if oid !~ '^[0-9]+$' then return; end if;
  select id into org from organizations where slug='play-manakoa';
  if org is null then return; end if;
  if not (
    regexp_replace(coalesce(p#>>'{customer,id}',''),'^gid://shopify/Customer/','')='10558046896421'
    or lower(trim(coalesce(p->>'email','')))='kyle@manakoavbc.com'
    or lower(trim(coalesce(p#>>'{customer,email}','')))='kyle@manakoavbc.com'
    or exists(select 1 from manakoa_company_orders where shopify_order_id=oid and organization_id=org)
  ) then return; end if;
  if exists(select 1 from orders where shopify_order_id=oid and organization_id<>org) then return; end if;
  if jsonb_typeof(p->'line_items') is distinct from 'array' or nullif(p->>'created_at','') is null
      or nullif(p->>'total_price','') is null then return; end if;
  placed := (p->>'created_at')::timestamptz;
  updated := coalesce(nullif(p->>'updated_at','')::timestamptz,placed);
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',l->>'id','title',coalesce(l->>'title',l->>'name','Item'),
    'variant',l->>'variant_title','sku',l->>'sku',
    'quantity',coalesce(nullif(l->>'quantity','')::integer,0),
    'current_quantity',coalesce(nullif(l->>'current_quantity','')::integer,nullif(l->>'quantity','')::integer,0),
    'unit_price',coalesce(nullif(l->>'price','')::numeric,0)
  ) order by n),'[]'::jsonb) into lines
  from jsonb_array_elements(p->'line_items') with ordinality as item(l,n);
  insert into manakoa_company_orders(shopify_order_id,organization_id,order_number,placed_at,shopify_updated_at,event_received_at,currency,original_total,current_total,financial_status,fulfillment_status,line_items)
  values(oid,org,coalesce(nullif(p->>'name',''),'#'||coalesce(p->>'order_number',oid)),placed,updated,received_at,coalesce(p->>'currency','USD'),
    (p->>'total_price')::numeric,coalesce(nullif(p->>'current_total_price','')::numeric,(p->>'total_price')::numeric),
    case when p->>'cancelled_at' is not null then 'cancelled' else coalesce(p->>'financial_status','unknown') end,
    case when p->>'cancelled_at' is not null then 'cancelled' else coalesce(p->>'fulfillment_status','unfulfilled') end,lines)
  on conflict(shopify_order_id) do update set order_number=excluded.order_number,placed_at=excluded.placed_at,shopify_updated_at=excluded.shopify_updated_at,event_received_at=excluded.event_received_at,currency=excluded.currency,original_total=excluded.original_total,current_total=excluded.current_total,financial_status=excluded.financial_status,fulfillment_status=excluded.fulfillment_status,line_items=excluded.line_items
  where (manakoa_company_orders.shopify_updated_at,manakoa_company_orders.event_received_at)<=(excluded.shopify_updated_at,excluded.event_received_at);
  update orders set is_company_order=true where organization_id=org and shopify_order_id=oid and not is_company_order;
end $$;
revoke all on function public.record_manakoa_company_order(jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.record_manakoa_company_order(jsonb,timestamptz) to service_role;

create or replace function public.classify_manakoa_company_order()
returns trigger language plpgsql set search_path=public as $$
begin
  if exists(select 1 from organizations where id=new.organization_id and slug='play-manakoa') then
    new.is_company_order := coalesce(new.is_company_order,false)
      or lower(trim(coalesce(new.customer_email,'')))='kyle@manakoavbc.com'
      or (lower(trim(coalesce(new.customer_first_name,'')))='kyle' and lower(trim(coalesce(new.customer_last_name,'')))='nishimoto')
      or exists(select 1 from manakoa_company_orders m where m.organization_id=new.organization_id and m.shopify_order_id=new.shopify_order_id);
    if tg_op='UPDATE' then new.is_company_order := new.is_company_order or old.is_company_order; end if;
  else
    new.is_company_order := false;
  end if;
  return new;
end $$;
revoke all on function public.classify_manakoa_company_order() from public,anon,authenticated;
drop trigger if exists classify_manakoa_company_order on public.orders;
create trigger classify_manakoa_company_order before insert or update of organization_id,customer_first_name,customer_last_name,customer_email,shopify_order_id,is_company_order on public.orders
for each row execute function public.classify_manakoa_company_order();

create or replace function public.capture_manakoa_company_order()
returns trigger language plpgsql set search_path=public as $$
begin
  if new.provider='shopify' and new.event_type in ('orders/create','orders/updated','orders/cancelled','orders/paid') then
    perform public.record_manakoa_company_order(new.payload,new.created_at);
  end if;
  return new;
end $$;
revoke all on function public.capture_manakoa_company_order() from public,anon,authenticated;
drop trigger if exists capture_manakoa_company_order on public.webhook_events;
create trigger capture_manakoa_company_order after insert on public.webhook_events
for each row execute function public.capture_manakoa_company_order();

-- Reconcile historical verified purchases, including direct/manual orders that
-- were never assigned to a campaign, without creating duplicate Shopify orders.
do $$
declare evt record;
begin
  for evt in select payload,created_at from webhook_events
    where provider='shopify' and event_type in ('orders/create','orders/updated','orders/cancelled','orders/paid')
      and (payload#>>'{customer,id}' in ('10558046896421','gid://shopify/Customer/10558046896421')
           or lower(trim(coalesce(payload->>'email','')))='kyle@manakoavbc.com'
           or lower(trim(coalesce(payload#>>'{customer,email}','')))='kyle@manakoavbc.com')
    order by created_at loop
    perform public.record_manakoa_company_order(evt.payload,evt.created_at);
  end loop;
end $$;
update orders set is_company_order=true where organization_id=(select id from organizations where slug='play-manakoa')
  and (lower(trim(coalesce(customer_email,'')))='kyle@manakoavbc.com'
     or (lower(trim(coalesce(customer_first_name,'')))='kyle' and lower(trim(coalesce(customer_last_name,'')))='nishimoto'));

CREATE OR REPLACE FUNCTION public.command_center_snapshot()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
 with sales as (
 select c.organization_id,count(distinct o.id) orders,coalesce(sum(i.unit_price*i.quantity),0) sales,
 coalesce(sum(i.contribution_amount-coalesce(i.refunded_contribution_amount,0)),0) raised,max(o.placed_at) last_order_at
 from order_items i join orders o on o.id=i.order_id join campaign_products cp on cp.id=i.campaign_product_id join campaigns c on c.id=cp.campaign_id
 where not o.is_company_order and o.status<>'cancelled' and order_in_department_period(c.organization_id,o.placed_at) group by c.organization_id
 ), agencies as (
 select o.id,o.name,o.slug,o.logo_url,o.organization_type,o.is_active,o.reporting_start_date,
 coalesce(s.orders,0) orders,coalesce(s.sales,0) sales,coalesce(s.raised,0) raised,s.last_order_at,
 (select count(*) from campaigns c where c.organization_id=o.id and c.status='active') active_campaigns,
 (select count(*) from portal_pin_credentials p where p.organization_id=o.id and p.access_status='pending') access_requests,
 p.review_status,p.version profile_version,p.updated_at profile_updated_at,
 (select count(*) from payout_requests r where r.organization_id=o.id and r.status='requested') payout_requests,
 (select coalesce(sum(r.requested_amount),0) from payout_requests r where r.organization_id=o.id and r.status in ('requested','approved','processing')) requested_amount
 from organizations o left join sales s on s.organization_id=o.id left join organization_payout_profiles p on p.organization_id=o.id
 ) select jsonb_build_object(
 'agencies',coalesce((select jsonb_agg(to_jsonb(a) order by a.name) from agencies a),'[]'::jsonb),
 'applications',(select count(*) from applications where status='pending'),
 'emailFailed',(select count(*) from portal_notification_emails where status='failed' or (status='sending' and attempts>=5 and lease_until<now())),
 'emailQueued',(select count(*) from portal_notification_emails where status in ('queued','sending')),
 'accessEmailIssues',(select count(*) from portal_access_email_queue where sent_at is null and last_error is not null),
 'syncIssues',(select count(*) from webhook_events where error_message is not null and created_at>now()-interval '7 days'),
 'activity',coalesce((select jsonb_agg(to_jsonb(e)) from (select e.id,e.organization_id,o.name organization_name,e.category,e.title,e.created_at from portal_notification_events e join organizations o on o.id=e.organization_id order by e.created_at desc limit 20)e),'[]'::jsonb),
 'updatedAt',now());
$function$;

CREATE OR REPLACE FUNCTION public.generate_campaign_payout(target_campaign uuid)
 RETURNS TABLE(payout_id uuid, gross_sales numeric, contribution_amount numeric, refunded_contribution numeric, payout_amount numeric, item_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_campaign public.campaigns%rowtype;
  v_payout_id uuid;
  v_gross numeric := 0;
  v_contribution numeric := 0;
  v_refunded numeric := 0;
  v_payout numeric := 0;
  v_count integer := 0;
  v_start date;
  v_end date;
begin
  perform pg_advisory_xact_lock(hashtext(target_campaign::text));

  select c.* into v_campaign
  from public.campaigns c
  where c.id = target_campaign;

  if not found then
    raise exception 'Campaign not found';
  end if;

  -- Designer commission programs are ongoing, not timed fundraising campaigns.
  if v_campaign.campaign_type is distinct from 'designer' and
     (v_campaign.ends_at is null or now() < v_campaign.ends_at + interval '35 days') then
    return;
  end if;
  perform 1 from public.organizations where id=v_campaign.organization_id for share;

  with accounted as (
    select
      oi.id as order_item_id,
      oi.order_id,
      oi.quantity,
      oi.unit_price,
      oi.contribution_amount,
      oi.refunded_contribution_amount,
      o.placed_at,
      coalesce(sum(case when p.status <> 'cancelled' then pi.contribution_amount else 0 end),0) as prior_contribution,
      coalesce(sum(case when p.status <> 'cancelled' then greatest(-pi.adjustment_amount,0) else 0 end),0) as prior_refund
    from public.order_items oi
    join public.campaign_products cp on cp.id = oi.campaign_product_id
    join public.orders o on o.id = oi.order_id
    left join public.payout_items pi on pi.order_item_id = oi.id
    left join public.payouts p on p.id = pi.payout_id
    where cp.campaign_id = target_campaign and not o.is_company_order
      and (v_campaign.campaign_type='designer' or o.status in ('paid','partially_refunded','refunded'))
      and public.order_in_department_period(v_campaign.organization_id, o.placed_at)
    group by oi.id, oi.order_id, oi.quantity, oi.unit_price, oi.contribution_amount,
             oi.refunded_contribution_amount, o.placed_at
  ),
  eligible as (
    select
      a.*,
      case when a.prior_contribution = 0 then a.contribution_amount else 0 end as new_contribution,
      greatest(a.refunded_contribution_amount - a.prior_refund, 0) as new_refund,
      case when a.prior_contribution = 0 then a.unit_price * a.quantity else 0 end as new_gross
    from accounted a
  )
  select
    coalesce(sum(e.new_gross),0),
    coalesce(sum(e.new_contribution),0),
    coalesce(sum(e.new_refund),0),
    coalesce(sum(e.new_contribution - e.new_refund),0),
    count(*) filter (where e.new_contribution <> 0 or e.new_refund <> 0)::integer,
    min(e.placed_at) filter (where e.new_contribution <> 0 or e.new_refund <> 0)::date,
    max(e.placed_at) filter (where e.new_contribution <> 0 or e.new_refund <> 0)::date
  into v_gross, v_contribution, v_refunded, v_payout, v_count, v_start, v_end
  from eligible e;

  if v_count = 0 then
    return;
  end if;

  insert into public.payouts (
    organization_id,
    campaign_id,
    status,
    period_start,
    period_end,
    gross_sales,
    contribution_amount,
    adjustment_amount,
    notes
  ) values (
    v_campaign.organization_id,
    v_campaign.id,
    'pending',
    v_start,
    coalesce(v_end, current_date),
    v_gross,
    v_contribution,
    -v_refunded,
    case
      when v_contribution = 0 and v_refunded > 0 then 'Refund adjustment generated after prior payout attribution'
      when v_refunded > 0 then 'Generated from unpaid campaign items with refund adjustments'
      else 'Generated from unpaid campaign order items'
    end
  )
  returning payouts.id into v_payout_id;

  with accounted as (
    select
      oi.id as order_item_id,
      oi.order_id,
      oi.contribution_amount,
      oi.refunded_contribution_amount,
      coalesce(sum(case when p.status <> 'cancelled' then pi.contribution_amount else 0 end),0) as prior_contribution,
      coalesce(sum(case when p.status <> 'cancelled' then greatest(-pi.adjustment_amount,0) else 0 end),0) as prior_refund
    from public.order_items oi
    join public.campaign_products cp on cp.id = oi.campaign_product_id
    join public.orders o on o.id = oi.order_id
    left join public.payout_items pi on pi.order_item_id = oi.id
    left join public.payouts p on p.id = pi.payout_id
    where cp.campaign_id = target_campaign and not o.is_company_order
      and (v_campaign.campaign_type='designer' or o.status in ('paid','partially_refunded','refunded'))
      and public.order_in_department_period(v_campaign.organization_id, o.placed_at)
    group by oi.id, oi.order_id, oi.contribution_amount, oi.refunded_contribution_amount
  )
  insert into public.payout_items (
    payout_id,
    order_id,
    order_item_id,
    contribution_amount,
    adjustment_amount
  )
  select
    v_payout_id,
    a.order_id,
    a.order_item_id,
    case when a.prior_contribution = 0 then a.contribution_amount else 0 end,
    -greatest(a.refunded_contribution_amount - a.prior_refund, 0)
  from accounted a
  where
    (case when a.prior_contribution = 0 then a.contribution_amount else 0 end) <> 0
    or greatest(a.refunded_contribution_amount - a.prior_refund, 0) <> 0;

  return query
  select
    v_payout_id,
    v_gross,
    v_contribution,
    v_refunded,
    v_payout,
    v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.queue_portal_sale_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare c record; o record; total_raised numeric; before_raised numeric; milestone integer;
begin
 select ca.* into c from campaign_products cp join campaigns ca on ca.id=cp.campaign_id where cp.id=new.campaign_product_id;
 select * into o from orders where id=new.order_id;
 if c.id is null or o.is_company_order or o.status='cancelled' or o.placed_at is null or o.placed_at < now()-interval '1 day' then return new; end if;
 if not order_in_department_period(c.organization_id,o.placed_at) then return new; end if;
 insert into portal_notification_events(organization_id,campaign_id,event_key,category,title,body,href)
 values(c.organization_id,c.id,'sale:'||c.id||':'||o.id,'new_sales','New fundraiser order',c.name||' received a new order.','/portal/orders?org='||c.organization_id||'&campaign='||c.id) on conflict(event_key) do nothing;
 if c.goal_amount>0 then
 select coalesce(sum(i.contribution_amount-coalesce(i.refunded_contribution_amount,0)),0) into total_raised
 from order_items i join campaign_products cp on cp.id=i.campaign_product_id join orders ord on ord.id=i.order_id
 where cp.campaign_id=c.id and not ord.is_company_order and ord.status<>'cancelled' and order_in_department_period(c.organization_id,ord.placed_at);
 before_raised:=total_raised-new.contribution_amount+coalesce(new.refunded_contribution_amount,0);
 foreach milestone in array array[25,50,75,100] loop
 if before_raised<c.goal_amount*milestone/100 and total_raised>=c.goal_amount*milestone/100 then
 insert into portal_notification_events(organization_id,campaign_id,event_key,category,title,body,href)
 values(c.organization_id,c.id,'goal:'||c.id||':'||c.goal_amount||':'||milestone,'campaign_milestones',milestone||'% of goal reached',c.name||' reached a fundraising milestone.','/portal/progress?org='||c.organization_id||'&campaign='||c.id) on conflict(event_key) do nothing;
 end if; end loop; end if;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION public.station_collection_balance(target_campaign uuid)
 RETURNS TABLE(gross_sales numeric, earned numeric, available numeric, pending numeric, paid numeric, has_open_request boolean)
 LANGUAGE sql
 SET search_path TO 'public'
AS $function$
  with eligible as (
    select i.*, o.status as order_status, c.campaign_type from order_items i
    join campaign_products cp on cp.id=i.campaign_product_id
    join campaigns c on c.id=cp.campaign_id
    join orders o on o.id=i.order_id
    where cp.campaign_id=target_campaign and not o.is_company_order and o.status <> 'cancelled'
      and public.order_in_department_period(c.organization_id,o.placed_at)
  ), earnings as (
    select coalesce(sum(quantity*unit_price-coalesce(refunded_merchandise_amount,0)),0) gross,
      coalesce(sum(contribution_amount-coalesce(refunded_contribution_amount,0)),0) earned,
      coalesce(sum(contribution_amount-coalesce(refunded_contribution_amount,0)) filter (where campaign_type='designer' or order_status in ('paid','partially_refunded','refunded')),0) collected_earned
    from eligible
  ), attributed as (
    select coalesce(sum(pi.payout_amount),0) total from payout_items pi
    join payouts p on p.id=pi.payout_id join eligible i on i.id=pi.order_item_id
    where p.status <> 'cancelled' and (i.campaign_type='designer' or i.order_status in ('paid','partially_refunded','refunded'))
  ), committed as (
    select coalesce(sum(payout_amount) filter(where status not in ('paid','cancelled')),0) pending,
      coalesce(sum(payout_amount) filter(where status='paid'),0) paid
    from payouts where campaign_id=target_campaign
  )
  select e.gross,e.earned,
    case when ca.campaign_type='designer' or (ca.ends_at is not null and now() >= ca.ends_at + interval '35 days')
      then greatest(0,e.collected_earned-a.total) else 0 end,
    c.pending,c.paid,
    exists(select 1 from payout_requests r where r.campaign_id=target_campaign and r.status in ('requested','approved','processing'))
  from earnings e cross join attributed a cross join committed c join campaigns ca on ca.id=target_campaign;
$function$;
