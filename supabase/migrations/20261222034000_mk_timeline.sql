alter table public.customer_design_reviews add column mk_player uuid references public.mk_players(id);
create table public.mk_timeline(id bigint generated always as identity primary key, player uuid not null references public.mk_players(id),store uuid not null,review uuid not null references public.customer_design_reviews(id) on delete cascade,garment text,variant text,status text,revision integer,feedback text,created_at timestamptz default now());
alter table public.mk_timeline enable row level security;
revoke all on public.mk_timeline from public,anon,authenticated;
grant all on public.mk_timeline to service_role;
create index on public.mk_timeline(player,id);
create function public.mk_review_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.mk_player is null or not exists(select 1 from public.mk_players where id=new.mk_player and store=new.campaign_id) then return new; end if;
 if tg_op='UPDATE' and old.status is not distinct from new.status and old.revision is not distinct from new.revision and old.hold_released is not distinct from new.hold_released then return new;end if;
 insert into public.mk_timeline(player,store,review,garment,variant,status,revision,feedback) values(new.mk_player,new.campaign_id,new.id,new.proof->>'garment',new.proof->>'variant',case when new.hold_released and new.status='approved' then 'released' else new.status end,new.revision,case when new.status='revision_requested' then new.revision_note end);
 return new;
end $$;
revoke all on function public.mk_review_event() from public,anon,authenticated;
create trigger mk_review_events after insert or update on public.customer_design_reviews for each row execute function public.mk_review_event();