alter table public.mk_players add column auto_art boolean not null default true;
update public.mk_players set auto_art=false where graphic is not null;