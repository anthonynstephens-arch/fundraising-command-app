create table public.store_featured_products(
 organization_id uuid not null references public.organizations(id) on delete cascade,
 product_id text not null check(product_id ~ '^gid://shopify/Product/[0-9]+$'),
 title text not null,
 image_url text,
 handle text,
 created_at timestamptz not null default now(),
 primary key(organization_id,product_id)
);
alter table public.store_featured_products enable row level security;
revoke all on public.store_featured_products from anon,authenticated;
grant all on public.store_featured_products to service_role;
