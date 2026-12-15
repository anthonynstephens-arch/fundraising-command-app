begin;
set local role service_role;
do $$
declare
  org uuid;
  other_org uuid;
  test_name text := 'Artwork test ' || gen_random_uuid();
  live_id uuid := gen_random_uuid();
  archived_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  original jsonb;
  remaining jsonb;
begin
  select id into org from public.organizations order by id limit 1;
  select id into other_org from public.organizations where id <> org order by id limit 1;
  if other_org is null then raise exception 'Two organizations required'; end if;

  insert into public.store_artwork_collections (organization_id, name)
    values (org, test_name), (org, test_name || ' empty'), (other_org, test_name);
  insert into public.organization_graphics (id, organization_id, name, url, collection_name,
      print_width_inches, garment_placement, storefront_enabled, deleted_at)
    values (live_id, org, 'Live', 'https://example.invalid/' || live_id, test_name, 4, 'left-chest', true, null),
           (archived_id, org, 'Archived', 'https://example.invalid/' || archived_id, test_name, 10, 'full-front', false, now()),
           (other_id, other_org, 'Other', 'https://example.invalid/' || other_id, test_name, 12, 'full-back', false, null);
  select jsonb_agg(to_jsonb(g) - 'collection_name' order by id) into original
    from public.organization_graphics g where id in (live_id, archived_id, other_id);

  delete from public.store_artwork_collections where organization_id = org and name = test_name || ' empty';
  if not found then raise exception 'Failed to delete empty collection'; end if;
  delete from public.store_artwork_collections where organization_id = org and name = test_name;
  if not found then raise exception 'Failed to delete populated collection'; end if;
  if exists (select 1 from public.organization_graphics where id in (live_id, archived_id) and collection_name is not null)
    or not exists (select 1 from public.organization_graphics where id = other_id and collection_name = test_name)
    then raise exception 'Wrong collection assignments'; end if;
  select jsonb_agg(to_jsonb(g) - 'collection_name' order by id) into remaining
    from public.organization_graphics g where id in (live_id, archived_id, other_id);
  if remaining is distinct from original then raise exception 'Artwork changed during deletion'; end if;
end $$;
rollback;
