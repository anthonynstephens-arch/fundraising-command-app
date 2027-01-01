create table public.manakoa_owner_push(
 endpoint text primary key, subscription jsonb not null,
 last_status integer, last_attempt timestamptz
);
alter table public.manakoa_owner_push enable row level security;
revoke all on public.manakoa_owner_push from public,anon,authenticated;
grant select,insert,update,delete on public.manakoa_owner_push to service_role;
insert into public.manakoa_owner_push(endpoint,subscription)
select distinct on(endpoint) endpoint,subscription from public.portal_push_subscriptions
where identity_type='user' and identity_id='4e9109ee-b524-4fbd-bc77-e31e0a97b510';
