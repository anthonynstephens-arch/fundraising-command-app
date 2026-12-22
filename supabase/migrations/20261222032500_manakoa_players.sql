create table public.mk_players(
 id uuid primary key default gen_random_uuid(), store uuid not null references public.campaigns(id),
 jersey text not null, first_name text not null,last_name text not null, family text not null,
 birthday date not null,parent_email text not null, graphic text, active boolean not null default true,
 unique(store,family,birthday,first_name,jersey)
);
create table public.mk_clubs(store uuid primary key references public.campaigns(id),program text not null,currency text not null,
 basis text not null check(basis in ('purchase','dollar')), rate numeric not null check(rate between 0 and 10000), enabled boolean not null, products text[] not null default '{}');
create table public.mk_tokens(token text primary key, player uuid references public.mk_players(id),purpose text not null, expires timestamptz not null);
create index on public.mk_tokens(expires);
create table public.mk_tickets(
 id uuid primary key default gen_random_uuid(),player uuid not null references public.mk_players(id),store uuid not null references public.campaigns(id),
 created_at timestamptz not null default now(), rate numeric not null,basis text not null,variants jsonb not null,
 backs jsonb not null,graphic text, order_id uuid unique references public.orders(id));
create index on public.mk_tickets(player);
create view public.mk_earnings with(security_invoker=true) as
 select t.id,t.player,t.store,t.backs,t.graphic,o.shopify_order_number as reference,o.placed_at,
 case when o.status::text in ('paid','partially_refunded') and not coalesce(o.is_company_order,false) and o.currency='USD'
 and o.subtotal>coalesce(r.refund,0) then floor(t.rate*case when t.basis='purchase' then 1 else o.subtotal-coalesce(r.refund,0) end) else 0 end points
 from public.mk_tickets t join public.orders o on o.id=t.order_id and o.campaign_id=t.store
 left join lateral (select sum(refunded_merchandise_amount) refund from public.order_items where order_id=o.id) r on true;
alter table public.mk_players enable row level security;
alter table public.mk_clubs enable row level security;
alter table public.mk_tokens enable row level security;
alter table public.mk_tickets enable row level security;
revoke all on public.mk_players,public.mk_tokens,public.mk_clubs,public.mk_tickets,public.mk_earnings from public,anon,authenticated;
grant all on public.mk_players,public.mk_tokens,public.mk_clubs,public.mk_tickets,public.mk_earnings to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('mk-private-art','mk-private-art',false,4194304,array['image/png']);
create function public.mk_throttle(k text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 delete from public.mk_tokens where expires<now();
 insert into public.mk_tokens(token,purpose,expires) values(gen_random_uuid()::text,k,now()+interval '15 min');
 return (select count(*)<=15 from public.mk_tokens where purpose=k);
end $$;
revoke all on function public.mk_throttle(text) from public,anon,authenticated;
grant execute on function public.mk_throttle(text) to service_role;