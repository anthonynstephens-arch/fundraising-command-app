alter table public.organization_graphics
  add column storefront_enabled boolean not null default false,
  add column print_width_inches numeric(4,2),
  add column garment_placement text,
  add constraint organization_graphics_valid_placement
    check (garment_placement in ('left-chest', 'right-chest', 'full-front', 'full-back', 'left-sleeve', 'right-sleeve')),
  add constraint organization_graphics_valid_width
    check (print_width_inches between 0.25 and 24),
  add constraint organization_graphics_complete_storefront_preset
    check (not storefront_enabled or (print_width_inches is not null and garment_placement is not null));
