alter table public.organization_graphics add column placement_note text;
update public.organization_graphics set placement_note=replace(garment_placement,'-',' ') where garment_placement is not null;
update public.organization_graphics g set storefront_enabled=true,print_width_inches=coalesce(print_width_inches,10),garment_placement=coalesce(garment_placement,'full-front'),placement_note=coalesce(placement_note,'') from public.organizations o where g.organization_id=o.id and o.slug='play-manakoa' and g.garment_placement is null and not g.storefront_enabled;
