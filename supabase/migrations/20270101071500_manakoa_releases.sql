create table public.mk_releases (
 store uuid references public.campaigns(id) on delete cascade,
 product text not null, revision integer not null default 1,
 rule jsonb not null, actor text not null, changed timestamptz not null default now(),
 primary key(store,product)
);
create table public.mk_release_orders (
 id uuid primary key default gen_random_uuid(), store uuid not null references public.campaigns(id),
 player uuid, state text not null default 'preparing' check(state in ('preparing','held','sold','released')),
 draft text unique, reward uuid, created_at timestamptz default now() not null,
 expires timestamptz not null default now()+interval '20 minutes'
);
create table public.mk_release_lines (
 reservation uuid references public.mk_release_orders(id) on delete cascade,
 store uuid not null, product text not null, size text not null, qty integer not null check(qty>0),
 primary key(reservation,product,size), foreign key(store,product) references public.mk_releases(store,product)
);
create index mk_release_stock on public.mk_release_lines(store,product);
create index mk_release_due on public.mk_release_orders(expires) where state in ('held','preparing');
alter table public.mk_releases enable row level security;
alter table public.mk_release_orders enable row level security;
alter table public.mk_release_lines enable row level security;
revoke all on public.mk_releases,public.mk_release_orders,public.mk_release_lines from public,anon,authenticated;
grant select,insert,update on public.mk_releases,public.mk_release_orders,public.mk_release_lines to service_role;

create function public.mk_release_stock(p_store uuid) returns table(product text,revision int,rule jsonb,used jsonb)
language sql stable set search_path='' as $$
 select r.product,r.revision,r.rule,coalesce((
 select jsonb_object_agg(s.size,s.n) from (
 select l.size,sum(l.qty) n from public.mk_release_lines l join public.mk_release_orders o on l.reservation=o.id
 where l.store=r.store and l.product=r.product and o.state<>'released' group by l.size
 ) s),'{}'::jsonb) from public.mk_releases r where r.store=p_store
$$;

create function public.mk_release_reserve(p_store uuid,p_player uuid,p_lines jsonb) returns uuid
language plpgsql set search_path='' as $$
declare r record; b record; n int; used int; hold uuid;
begin
 -- Lock products in a stable order before checking the complete cart.
 perform 1 from public.mk_releases where store=p_store and product in
 (select x->>'product' from jsonb_array_elements(p_lines) x) order by product for update;
 for r in select * from public.mk_releases where store=p_store and product in
 (select x->>'product' from jsonb_array_elements(p_lines) x) and rule<>'{}'::jsonb order by product loop
  if (r.rule->>'exclusive')::boolean and p_player is null then
   raise exception 'Sign in as a player for this club to buy this exclusive.'; end if;
  if hold is null then insert into public.mk_release_orders(store,player) values(p_store,p_player) returning id into hold; end if;
  if not (r.rule ? 'total' or r.rule ? 'sizes') then continue; end if;
  select sum((x->>'qty')::int) into n from jsonb_array_elements(p_lines) x where x->>'product'=r.product;
  select coalesce(sum(l.qty),0) into used from public.mk_release_lines l join public.mk_release_orders o on o.id=l.reservation
  where l.store=p_store and l.product=r.product and o.state<>'released';
  if r.rule ? 'total' and used+n>(r.rule->>'total')::int then
   raise exception 'Not enough left in this release. Refresh and reduce the quantity.'; end if;
  for b in select x->>'size' as label,sum((x->>'qty')::int) as quantity from jsonb_array_elements(p_lines) x
   where x->>'product'=r.product group by 1 loop
   if r.rule ? 'sizes' then
    select coalesce(sum(l.qty),0) into used from public.mk_release_lines l join public.mk_release_orders o on o.id=l.reservation
     where l.store=p_store and l.product=r.product and l.size=b.label and o.state<>'released';
    if used+b.quantity>coalesce((r.rule->'sizes'->>b.label)::int,0) then
     raise exception 'Not enough left in that size. Refresh and choose another size or quantity.'; end if;
   end if;
   insert into public.mk_release_lines values(hold,p_store,r.product,b.label,b.quantity);
  end loop;
 end loop;
 return hold;
end $$;
revoke execute on function public.mk_release_stock(uuid),public.mk_release_reserve(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.mk_release_stock(uuid),public.mk_release_reserve(uuid,uuid,jsonb) to service_role;
