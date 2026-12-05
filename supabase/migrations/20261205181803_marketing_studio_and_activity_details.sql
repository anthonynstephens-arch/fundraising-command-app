alter table public.portal_activity_log add column request_meta jsonb not null default '{}'::jsonb;
alter table public.portal_activity_log drop constraint portal_activity_log_kind_check,
 add constraint portal_activity_log_kind_check check(kind in ('page_view','download','request','storefront_sign_in','sign_in'));
alter table public.marketing_templates add column metadata jsonb not null default '{}'::jsonb;
alter table public.marketing_templates alter column user_id drop not null;
alter table public.marketing_activity alter column user_id drop not null;
alter table public.marketing_tracking_links alter column created_by drop not null;
alter table public.marketing_tracking_links add column label text not null default '', add column enabled boolean not null default true;
alter table public.marketing_tracking_links drop constraint marketing_tracking_links_campaign_id_channel_key;
create index marketing_tracking_campaign_idx on public.marketing_tracking_links(campaign_id,created_at desc);
create table public.marketing_studio_settings (
 campaign_id uuid primary key references public.campaigns(id) on delete cascade,
 organization_id uuid not null references public.organizations(id) on delete cascade,
 settings jsonb not null default '{}'::jsonb check(jsonb_typeof(settings)='object' and octet_length(settings::text)<20000),
 updated_by text not null, updated_at timestamptz not null default now()
);
alter table public.marketing_studio_settings enable row level security;
revoke all on public.marketing_studio_settings from public,anon,authenticated;
grant select,insert,update on public.marketing_studio_settings to service_role;
create or replace function public.marketing_link_counts(p_campaign uuid)
returns table(tracking_link_id uuid,clicks bigint) language sql stable security invoker set search_path='' as $$
 select c.tracking_link_id,count(*) from public.marketing_clicks c where c.campaign_id=p_campaign group by c.tracking_link_id
$$;
revoke all on function public.marketing_link_counts(uuid) from public,anon,authenticated;
grant execute on function public.marketing_link_counts(uuid) to service_role;
