alter table public.manakoa_help
 add column ai boolean not null default false,
 add column human boolean not null default false,
 add column handoff_note text;
create index manakoa_help_human on public.manakoa_help(thread) where human;
create table public.manakoa_ai_budget(month_start date primary key, calls integer not null);
alter table public.manakoa_ai_budget enable row level security;
revoke all on public.manakoa_ai_budget from public,anon,authenticated;
grant select,insert,update on public.manakoa_ai_budget to service_role;
create function public.reserve_manakoa_reply() returns boolean language plpgsql security invoker set search_path='' as $$
begin
 insert into public.manakoa_ai_budget as b values(date_trunc('month',now() at time zone 'America/Detroit')::date,1)
 on conflict(month_start) do update set calls=b.calls+1 where b.calls<1000;
 return found;
end $$;
revoke all on function public.reserve_manakoa_reply() from public,anon,authenticated;
grant execute on function public.reserve_manakoa_reply() to service_role;
