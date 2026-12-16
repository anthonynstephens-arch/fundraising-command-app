-- Shared club directories have an independent draft, publication and rollback.
-- Only the server can write. Both club permissions are checked on each request.
create table public.organization_store_styles (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 revision integer not null check (revision > 0),
 draft jsonb not null check (jsonb_typeof(draft) = 'object'),
 published jsonb check (jsonb_typeof(published) = 'object'),
 previous jsonb check (jsonb_typeof(previous) = 'object'),
 updated_at timestamptz not null default now(),
 updated_by text not null,
 published_at timestamptz,
 check ((published is null) = (published_at is null))
);
alter table public.organization_store_styles enable row level security;
revoke all on table public.organization_store_styles from public, anon, authenticated, service_role;
grant select,insert,update on table public.organization_store_styles to service_role;
