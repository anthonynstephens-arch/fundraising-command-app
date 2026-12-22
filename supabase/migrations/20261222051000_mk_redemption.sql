create table public.mk_rewards(
 id uuid primary key default gen_random_uuid(),store uuid not null references public.campaigns(id),title text not null check(length(title) between 1 and 70),
 cost integer not null check(cost>0),cents integer not null check(cents between 0 and 1000000),active boolean not null default true);
create table public.mk_claims(
 id uuid primary key,store uuid not null references public.campaigns(id),player uuid not null references public.mk_players(id),
 reward uuid not null references public.mk_rewards(id),title text not null,cost integer not null check(cost>0),cents integer not null,
 state text not null check(state in ('holding','checkout','used','pickup','delivered','returned')),
 draft text unique,invoice text,created_at timestamptz not null default now());
create index on public.mk_claims(store,player);
create unique index mk_one_open on public.mk_claims(player) where state in ('holding','checkout');
alter table public.mk_rewards enable row level security;
alter table public.mk_claims enable row level security;
revoke all on public.mk_rewards,public.mk_claims from public,anon,authenticated;
grant all on public.mk_rewards,public.mk_claims to service_role;
create view public.mk_wallet with(security_invoker=true) as
 select p.id,p.store,coalesce((select sum(points) from public.mk_earnings e where e.player=p.id and e.store=p.store),0)
 -coalesce((select sum(cost) from public.mk_claims c where c.player=p.id and c.store=p.store and state<>'returned'),0) balance
 from public.mk_players p;
revoke all on public.mk_wallet from public,anon,authenticated;
grant select on public.mk_wallet to service_role;
create function public.mk_claim(s uuid,p uuid,r uuid,k uuid,discount boolean) returns uuid language plpgsql security invoker set search_path='' as $$
declare item public.mk_rewards;
begin
 perform 1 from public.mk_players where id=p and store=s and active for update;
 if not found or not exists(select 1 from public.mk_clubs where store=s and enabled) then return null;end if;
 select * into item from public.mk_rewards where id=r and store=s and active and (cents>0)=discount for share;
 if not found or item.cost>(select balance from public.mk_wallet where id=p and store=s) then return null; end if;
 insert into public.mk_claims(id,store,player,reward,title,cost,cents,state) values(k,s,p,r,item.title,item.cost,item.cents,case when discount then 'holding' else 'pickup' end) on conflict do nothing;
 if found then return k;end if;
 return null;
end $$;
revoke all on function public.mk_claim(uuid,uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.mk_claim(uuid,uuid,uuid,uuid,boolean) to service_role;