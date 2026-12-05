create table public.platform_feature_updates (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid references public.organizations(id) on delete cascade,
 title text not null check(length(trim(title)) between 1 and 140),
 body text not null check(length(trim(body)) between 1 and 4000),
 kind text not null check(kind in ('new','improved','fixed')),
 status text not null default 'draft' check(status in ('draft','published','archived')),
 published_at timestamptz,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(status<>'published' or published_at is not null)
);
create index platform_feature_updates_published on public.platform_feature_updates(organization_id,published_at desc) where status='published';
create table public.platform_feature_update_dismissals (
 update_id uuid not null references public.platform_feature_updates(id) on delete cascade,
 identity_key text not null check(identity_key ~ '^(user|pin):[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'),
 dismissed_at timestamptz not null default now(),
 primary key(update_id,identity_key)
);
create index platform_feature_update_dismissal_identity on public.platform_feature_update_dismissals(identity_key,update_id);
alter table public.platform_feature_updates enable row level security;
alter table public.platform_feature_update_dismissals enable row level security;
revoke all on public.platform_feature_updates, public.platform_feature_update_dismissals from public,anon,authenticated;
grant all on public.platform_feature_updates, public.platform_feature_update_dismissals to service_role;
