create table public.store_artwork_collections (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (name=btrim(name) and length(name) between 1 and 80),
  primary key (organization_id,name)
);
create unique index store_artwork_collection_names on public.store_artwork_collections(organization_id,lower(name));
alter table public.store_artwork_collections enable row level security;
revoke all on public.store_artwork_collections from anon,authenticated;
grant select,insert,update,delete on public.store_artwork_collections to service_role;
alter table public.organization_graphics add column collection_name text,
  add foreign key (organization_id,collection_name) references public.store_artwork_collections(organization_id,name) on update cascade;
