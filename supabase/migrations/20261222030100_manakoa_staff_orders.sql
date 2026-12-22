create table public.manakoa_staff_orders (
 id uuid primary key, campaign_id uuid not null references public.campaigns(id),
 actor text not null, lines jsonb not null, note text not null, created_at timestamptz default now() not null,
 draft_name text, draft_id text, status text not null default 'sending' check(status in ('sending','submitted','blocked'))
);
alter table public.manakoa_staff_orders enable row level security;
revoke all on public.manakoa_staff_orders from public, anon, authenticated;
grant select,insert,update on public.manakoa_staff_orders to service_role;
create index manakoa_staff_history on public.manakoa_staff_orders(campaign_id,created_at desc);
