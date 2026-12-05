alter table public.portal_activity_log drop constraint portal_activity_log_auth_type_check,
 add constraint portal_activity_log_auth_type_check check(auth_type in ('account','pin','storefront_badge','storefront_password','visitor'));
alter table public.portal_activity_log drop constraint portal_activity_log_kind_check,
 add constraint portal_activity_log_kind_check check(kind in ('page_view','download','request','storefront_sign_in','sign_in','storefront_view','storefront_action'));
create index portal_activity_storefront_org_idx on public.portal_activity_log(organization_id,created_at desc) where kind in ('storefront_view','storefront_action');
create function public.store_visitor_summary(p_org uuid)
returns table(page_views bigint,browser_sessions bigint,bot_views bigint) language sql stable security invoker set search_path='' as $$
 select count(*) filter(where coalesce(request_meta->>'device','')<>'Bot'),
 count(distinct coalesce(request_meta->>'session_id',actor_id)) filter(where coalesce(request_meta->>'device','')<>'Bot'),
 count(*) filter(where request_meta->>'device'='Bot')
 from public.portal_activity_log where organization_id=p_org and kind='storefront_view' and created_at>now()-interval '7 days'
 and actor_id not in ('4e9109ee-b524-4fbd-bc77-e31e0a97b510','pin:be4c6af7-cda2-4c19-a0b5-11ad818a7efe') and lower(actor_name)<>'anthony@detroitdecalandapparel.com'
$$;
revoke all on function public.store_visitor_summary(uuid) from public,anon,authenticated;
grant execute on function public.store_visitor_summary(uuid) to service_role;
