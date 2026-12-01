create table if not exists public.store_password_settings (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 required boolean not null default false,
 password_hash text,
 revision uuid not null default gen_random_uuid()
);
alter table public.store_password_settings enable row level security;
revoke all on public.store_password_settings from anon, authenticated;
grant select,insert,update,delete on public.store_password_settings to service_role;
create table if not exists public.store_password_attempts (
 organization_id uuid not null references public.organizations(id) on delete cascade,
 client_key text not null,
 bucket bigint not null,
 attempts integer not null default 1,
 primary key(organization_id,client_key,bucket)
);
alter table public.store_password_attempts enable row level security;
revoke all on public.store_password_attempts from anon,authenticated;
grant select,insert,update,delete on public.store_password_attempts to service_role;
create or replace function public.count_store_password_attempt(p_org uuid,p_client text,p_bucket bigint) returns integer language sql security invoker set search_path='' as $$
 insert into public.store_password_attempts(organization_id,client_key,bucket) values(p_org,p_client,p_bucket)
 on conflict(organization_id,client_key,bucket) do update set attempts=public.store_password_attempts.attempts+1 returning attempts;
$$;
revoke all on function public.count_store_password_attempt(uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.count_store_password_attempt(uuid,text,bigint) to service_role;