create function public.mk_match_roster_art() returns void language sql security definer set search_path='' as $$
 with roster as (
 select p.id,p.store,p.jersey,p.family,c.slug,c.organization_id,
 count(*) over(partition by p.store,p.jersey,p.family) as peers
 from public.mk_players p join public.campaigns c on c.id=p.store
 where p.active and c.slug in ('manakoa-volleyball','manakoa-flag-football')
 and c.organization_id='318fccfa-17c8-49f5-aeba-7c164445414f'
 ), matches as (
 select r.id,case when count(g.id)=1 and count(o.id)=1 then min(g.url) end as artwork
 from roster r left join public.organization_graphics g on r.peers=1 and g.organization_id=r.organization_id and g.deleted_at is null
 and regexp_replace(lower(trim(g.name)),'^#?[[:space:]]*([0-9]+)[[:space:]]+','\1 ')=r.jersey||' '||r.family
 and case when r.slug='manakoa-volleyball' then coalesce(g.collection_name,'') !~* 'flag|football' else coalesce(g.collection_name,'') !~* 'vball|volleyball' end
 left join storage.objects o on o.bucket_id='store-designer-artwork' and o.name=r.organization_id::text||'/'||split_part(g.url,'/',10)
 and g.url='https://cuzxnryslupnrlasntxl.supabase.co/storage/v1/object/public/store-designer-artwork/'||o.name
 and o.name ~ '/[a-f0-9-]{36}[.]png$'
 group by r.id)
 update public.mk_players p set graphic=m.artwork from matches m where p.id=m.id and p.auto_art and p.graphic is distinct from m.artwork;
$$;
revoke all on function public.mk_match_roster_art() from public, anon, authenticated;
create function public.mk_refresh_roster_art() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform public.mk_match_roster_art();
 return null;
end;$$;
revoke all on function public.mk_refresh_roster_art() from public, anon, authenticated;
create trigger mk_match_on_roster after insert or delete or update of jersey,family,active,store on public.mk_players for each statement execute function public.mk_refresh_roster_art();
create trigger mk_match_on_library after insert or delete or update of name,url,collection_name,deleted_at,organization_id on public.organization_graphics for each statement execute function public.mk_refresh_roster_art();
select public.mk_match_roster_art();