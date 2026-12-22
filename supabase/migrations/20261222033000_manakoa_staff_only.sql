alter table public.manakoa_staff_orders add column shop_order text unique,add column paid boolean default false not null,add column spend numeric default 0 not null,add column units int default 0 not null,add column shop_updated timestamptz;
create function public.mk_staff_capture() returns trigger language plpgsql set search_path='' as $$
declare p jsonb:=new.payload; oid text:=p->>'id'; ref text; stamp timestamptz;
begin
 if new.provider<>'shopify' or new.event_type not in ('orders/create','orders/updated','orders/cancelled','orders/paid') or oid is null then return new; end if;
 if not exists(select 1 from public.manakoa_staff_orders where shop_order=oid) then
   if not (coalesce(p->>'tags','') ilike '%Manakoa Staff%' or p->>'source_name'='shopify_draft_order') then return new; end if;
   select v->>'value' into ref from jsonb_array_elements(case when jsonb_typeof(p->'note_attributes')='array' then p->'note_attributes' else '[]' end) v where v->>'name'='Manakoa staff ID' limit 1;
   ref:=coalesce(ref,substring(p->>'note' from 'Reference ([a-f0-9-]{36})'));
   if ref is null then return new;end if;
 end if;
 stamp:=coalesce((p->>'updated_at')::timestamptz,new.created_at);
 update public.manakoa_staff_orders set shop_order=oid,shop_updated=stamp,
 paid=(p->>'cancelled_at' is null and coalesce(p->>'financial_status','') in ('paid','partially_refunded')),
 spend=coalesce((p->>'current_total_price')::numeric,(p->>'total_price')::numeric,0),
 units=coalesce((select sum(coalesce((i->>'current_quantity')::int,(i->>'quantity')::int)) from jsonb_array_elements(p->'line_items') i),0)
 where (shop_order=oid or (shop_order is null and id::text=ref and status in ('sending','submitted'))) and (shop_updated is null or shop_updated<=stamp);
 if found then update public.orders set is_company_order=true where shopify_order_id=oid and not is_company_order;end if;
 return new;
end $$;
create trigger mk_staff_capture after insert on public.webhook_events for each row execute function public.mk_staff_capture();