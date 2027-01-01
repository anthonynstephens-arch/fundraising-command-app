create table public.manakoa_help (
 id bigint generated always as identity primary key,
 thread text not null,
 source text not null,
 body text not null check(char_length(body) between 1 and 1500),
 staff boolean not null default false,
 client text,
 created_at timestamptz not null default now()
);
alter table public.manakoa_help enable row level security;
revoke all on public.manakoa_help from public,anon,authenticated;
grant select,insert on public.manakoa_help to service_role;
create index on public.manakoa_help(thread,id);
create index on public.manakoa_help(client,created_at);
