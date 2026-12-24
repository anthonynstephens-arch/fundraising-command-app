create or replace function public.manakoa_overview_activity(store_ids uuid[])
returns table(club text, guests bigint, views bigint, players bigint)
language sql stable security invoker set search_path=public as $$
 select c.slug::text,
 count(distinct l.actor_id) filter(where l.kind='storefront_view' and l.auth_type='visitor'),
 count(*) filter(where l.kind='storefront_view' and (l.auth_type='visitor' or l.actor_id like 'player:%')),
 count(distinct l.actor_id) filter(where l.kind='storefront_sign_in' and l.actor_id like 'player:%' and l.source='server')
 from campaigns c left join portal_activity_log l on l.organization_id=c.organization_id and l.context=c.slug
 and l.created_at>=now()-interval '30 days' and l.kind in ('storefront_view','storefront_sign_in')
 where c.id=any(store_ids) and c.slug in ('manakoa-volleyball','manakoa-flag-football')
 group by c.slug order by c.slug desc
$$;
revoke all on function public.manakoa_overview_activity(uuid[]) from public,anon,authenticated;
grant execute on function public.manakoa_overview_activity(uuid[]) to service_role;