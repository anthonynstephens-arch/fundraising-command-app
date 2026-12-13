-- The product IDs are scoped to one campaign and checked on every write.
-- Revisions prevent two open portal windows from overwriting each other.
alter table public.campaigns
  add column storefront_sections jsonb not null default '{"revision":0,"sections":[]}'::jsonb
  constraint campaigns_storefront_sections_shape check (
    jsonb_typeof(storefront_sections) = 'object'
    and storefront_sections ?& array['revision','sections']
    and jsonb_typeof(storefront_sections->'revision') = 'number'
    and jsonb_typeof(storefront_sections->'sections') = 'array'
  );
