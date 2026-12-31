create table public.mk_purchase_queue(order_id uuid primary key references public.orders(id) on delete cascade, store uuid not null,rate numeric not null,basis text not null,queued timestamptz default now());
alter table public.mk_purchase_queue enable row level security;
revoke all on public.mk_purchase_queue from anon,authenticated;
create function public.mk_queue_paid() returns trigger language plpgsql security definer set search_path='' as $$
begin
insert into public.mk_purchase_queue(order_id,store,rate,basis)
select new.id,c.store,c.rate,c.basis from public.mk_clubs c where c.store=new.campaign_id and c.enabled and new.status in ('paid','partially_refunded') and not new.is_company_order and new.currency='USD' and new.subtotal>0 and new.placed_at >= '2026-12-31 21:00:00+00' and c.store in ('4315e096-894e-4647-b64e-98ba100e796e','80dc3cc3-23ef-4068-b520-9baf69a29798')
on conflict do nothing;
return new;
end $$;
revoke execute on function public.mk_queue_paid() from public,anon,authenticated;
create trigger mk_paid_queue after insert or update of status,campaign_id,customer_email,subtotal on public.orders for each row execute function public.mk_queue_paid();
insert into public.mk_purchase_queue(order_id,store,rate,basis)
select o.id,c.store,c.rate,c.basis from public.orders o join public.mk_clubs c on o.campaign_id=c.store where o.status='paid' and not o.is_company_order and o.currency='USD' and o.subtotal>0 on conflict do nothing;
create view public.mk_pending with (security_invoker=true) as
select q.order_id,q.store,q.rate,q.basis,q.queued,o.shopify_order_number as reference,o.placed_at,
floor(q.rate*case when q.basis='purchase' then 1 else o.subtotal-r.refunds end) points
from public.mk_purchase_queue q join public.orders o on o.id=q.order_id and o.campaign_id=q.store
cross join lateral(select coalesce(sum(i.refunded_merchandise_amount),0) refunds from public.order_items i where i.order_id=o.id) r
where o.status in ('paid','partially_refunded') and not o.is_company_order and o.currency='USD' and o.subtotal>r.refunds
and not exists(select from public.mk_tickets t where t.order_id=o.id)
and not exists(select from public.manakoa_staff_orders s where s.shop_order=o.shopify_order_id);
revoke all on public.mk_pending from public,anon,authenticated;
create function public.mk_reconcile_paid() returns bigint language sql set search_path='' as $$
with candidates as (
select q.order_id,q.store,q.rate,q.basis,p.id player,count(*) over(partition by q.order_id) n
from public.mk_pending q join public.orders o on o.id=q.order_id join public.mk_players p on p.store=q.store and p.active
where q.queued<now()-interval '10 minutes' and nullif(lower(trim(o.customer_email)),'') is not null
and (lower(trim(p.parent_email))=lower(trim(o.customer_email)) or exists (
select from public.mk_tickets t join public.orders prev on prev.id=t.order_id where t.store=p.store and t.player=p.id and prev.shopify_order_number in ('#5192','#5193','#5160','#5162') and lower(trim(prev.customer_email))=lower(trim(o.customer_email))))
), added as (
insert into public.mk_tickets(order_id,store,player,rate,basis,variants,backs)
select order_id,store,player,rate,basis,'{}','{}' from candidates where n=1 on conflict(order_id) do nothing returning id)
select count(*) from added $$;
revoke execute on function public.mk_reconcile_paid() from public,anon,authenticated;
select cron.schedule('manakoa-paid-rewards','*/5 * * * *','select public.mk_reconcile_paid()');