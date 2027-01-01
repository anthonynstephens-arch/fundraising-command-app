alter table public.manakoa_help
 add column contact_name text,
 add column contact_email text,
 add column player_label text,
 add column screenshot text,
 add column has_image boolean generated always as (screenshot is not null) stored;
