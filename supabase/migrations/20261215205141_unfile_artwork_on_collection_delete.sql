-- Deleting a collection only clears its label. Keep ownership, asset data and
-- visibility intact for all graphics, including those already soft-deleted.
set local lock_timeout = '3s';
alter table public.organization_graphics
  drop constraint organization_graphics_organization_id_collection_name_fkey,
  add constraint organization_graphics_organization_id_collection_name_fkey
    foreign key (organization_id, collection_name)
    references public.store_artwork_collections (organization_id, name)
    on update cascade on delete set null (collection_name);
