-- Storefront presentation is independent of catalog, pricing and sales status.
-- All reads and writes go through the storefront server routes.
create table public.store_styles (
 campaign_id uuid primary key references public.campaigns(id) on delete cascade,
 organization_id uuid not null references public.organizations(id) on delete cascade,
 revision integer not null check (revision > 0),
 draft jsonb not null check (jsonb_typeof(draft) = 'object'),
 published jsonb check (jsonb_typeof(published) = 'object'),
 previous jsonb check (jsonb_typeof(previous) = 'object'),
 updated_at timestamptz not null default now(),
 updated_by text not null,
 published_at timestamptz,
 check ((published is null) = (published_at is null))
);
create index store_styles_organization_idx on public.store_styles(organization_id);
alter table public.store_styles enable row level security;
revoke all on public.store_styles from public,anon,authenticated;
grant select,insert,update on public.store_styles to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('store-style-private','store-style-private',false,4194304,array['image/webp']);
