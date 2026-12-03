create table public.customer_design_reviews (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id),
  graphic_id uuid not null references public.organization_graphics(id),
  variant_id text not null,
  quantity integer not null check (quantity between 1 and 100),
  proof jsonb not null check (jsonb_typeof(proof) = 'object'),
  status text not null default 'awaiting_payment' check (status in
    ('awaiting_payment','pending_review','revision_requested','approved')),
  shopify_order_id text,
  shopify_line_id text,
  revision_note text,
  revision integer not null default 1 check (revision > 0),
  reviewed_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(shopify_order_id,shopify_line_id),
  check (status='awaiting_payment' or (shopify_order_id is not null and shopify_line_id is not null)),
  check (status <> 'revision_requested' or length(trim(coalesce(revision_note,''))) > 0)
);
create index customer_design_reviews_queue on public.customer_design_reviews(campaign_id,status,created_at);
alter table public.customer_design_reviews enable row level security;
revoke all on public.customer_design_reviews from anon,authenticated;
grant select,insert,update on public.customer_design_reviews to service_role;
alter table public.customer_design_reviews
  add column draft_order_id text unique,
  add column customer_token_hash text not null,
  add column hold_released boolean not null default false;
alter table public.customer_design_reviews add column order_name text;
alter table public.customer_design_reviews add column last_checked_at timestamptz;
create index customer_designs_reconcile on public.customer_design_reviews(last_checked_at nulls first)
  where draft_order_id is not null and not hold_released;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('store-designer-artwork','store-designer-artwork',true,4000000,array['image/png','image/jpeg','image/webp'])
on conflict(id) do nothing;
