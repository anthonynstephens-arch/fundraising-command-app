create or replace function public.notify_custom_design_review() returns trigger
language plpgsql security definer set search_path=public as $$
declare org uuid;
begin
 if new.status='pending_review' and (tg_op='INSERT' or old.status is distinct from new.status or old.revision is distinct from new.revision) then
  select organization_id into org from campaigns where id=new.campaign_id;
  insert into portal_notification_events(organization_id,campaign_id,event_key,category,title,body,href)
  values(org,new.campaign_id,'design-review:'||new.id||':'||new.revision,'new_sales',
   'Design approval needed · '||coalesce(new.order_name,'Custom order'),
   coalesce(new.proof->'customer'->>'name','Customer')||E'\n'||coalesce(new.proof->'customer'->>'email','')||E'\n'||coalesce(new.proof->>'garment','Custom apparel')||' · '||coalesce(new.proof->>'variant','')||' · Quantity '||new.quantity||E'\nReview the proof and approve production or request changes.',
   '/portal/design-approvals?org='||org||'&campaign='||new.campaign_id||'&review='||new.id)
  on conflict(event_key) do nothing;
 end if;
 return new;
end $$;
create trigger customer_design_review_notification after insert or update on public.customer_design_reviews for each row execute function public.notify_custom_design_review();

insert into public.portal_notification_events(organization_id,campaign_id,event_key,category,title,body,href)
select c.organization_id,r.campaign_id,'design-review:'||r.id||':'||r.revision,'new_sales',
 'Design approval needed · '||coalesce(r.order_name,'Custom order'),
 coalesce(r.proof->'customer'->>'name','Customer')||E'\n'||coalesce(r.proof->'customer'->>'email','')||E'\n'||coalesce(r.proof->>'garment','Custom apparel')||' · '||coalesce(r.proof->>'variant','')||' · Quantity '||r.quantity||E'\nReview the proof and approve production or request changes.',
 '/portal/design-approvals?org='||c.organization_id||'&campaign='||r.campaign_id||'&review='||r.id
from public.customer_design_reviews r join public.campaigns c on c.id=r.campaign_id
where r.status='pending_review'
on conflict(event_key) do nothing;
